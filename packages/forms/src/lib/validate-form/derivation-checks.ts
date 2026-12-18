import * as z from 'zod/mini';
import { formatIssuePath } from '@schema-engine/registry';
import { ConstraintLogicSchema } from '../../schemas/base-field.js';
import { isDerivedReference } from '../../derivations/reference.js';
import { resolveFieldRef } from '../field-ref.js';
import { walkNamedElements } from '../field-scope.js';
import { findCycles, type GraphEdge } from './derivation-graph.js';
import { acceptsTypes, declaredInputs, outputMember } from './derivation-schema.js';
import { codedIssue, type DerivationCycleNode, type FormValidationIssue, type Path } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import type { ParsedDerivationEntry } from './parse-derivations.js';
import type { RetainedStep } from './parse-elements.js';
import { indexSourceFields, isObject, valueTypesOf, withoutRowIndexes, type SourceFields } from './source-fields.js';
import { warnOnce } from './warn-once.js';

/** What the derivation checks read of a form: its id, the derivations that passed parsing, every id its document gives, and its steps. */
export interface DerivationForm {
	readonly id: string;
	readonly entries: readonly ParsedDerivationEntry[];
	readonly ids: ReadonlySet<string>;
	readonly steps: readonly RetainedStep[];
}

/** What the derivation checks need of the engine. */
export type DerivationCheckOptions = Pick<ValidateFormOptions, 'elements' | 'owner' | 'strict'>;

/** What {@link derivationIssues} found: the issues, and the derivations whose inputs it could not check the kind of. */
export interface DerivationChecks {
	readonly issues: FormValidationIssue[];
	/**
	 * The ids of the derivations for which a field's kind of value could not be compared with what an input takes: the
	 * `input` schema has no JSON Schema, or a source field does not say what it holds. The runtime warns once when such a
	 * derivation finds its inputs invalid, since the parse-time check that would have said so did not run.
	 */
	readonly unchecked: ReadonlySet<string>;
}

const inputPath = (entry: ParsedDerivationEntry, name: string): Path => ['derivations', entry.index, 'inputs', name];

/** Where a field source resolves: its path as written from the root, without row indexes, and whether it is inside a row. */
function resolveSource(source: string, fields: SourceFields) {
	const resolved = resolveFieldRef(source);
	const path = withoutRowIndexes(resolved);
	const segments = path.split('.');
	const inRow =
		path !== resolved ||
		segments.slice(0, -1).some((_, index) => fields.rowContainers.has(segments.slice(0, index + 1).join('.')));
	return { resolved, path, inRow };
}

/**
 * The refusal of an input that reads a field the form does not declare: an issue under `strict`, else `undefined` after a
 * warning logged once.
 */
function unknownSource(
	form: Pick<DerivationForm, 'id'>,
	entry: ParsedDerivationEntry,
	name: string,
	source: string,
	resolved: string,
	{ owner, strict }: Pick<DerivationCheckOptions, 'owner' | 'strict'>,
): FormValidationIssue | undefined {
	const at = inputPath(entry, name);
	const message = `Input '${name}' of derivation '${entry.item.id}' reads '${source}', which resolves to '${resolved}', and the form declares no field there, so it reads no value unless the host renders that field itself.`;
	if (strict) {
		return codedIssue(at, message, 'forms/unknown-derivation-source', {
			derivation: entry.item.id,
			input: name,
			field: source,
		});
	}
	warnOnce(owner, form.id, `${formatIssuePath(at)}: ${message}`);
	return undefined;
}

const fieldInputs = (entry: ParsedDerivationEntry): Array<[string, string]> =>
	Object.entries(entry.item.inputs).flatMap(([name, source]) => (typeof source === 'string' ? [[name, source]] : []));

/**
 * What `strict` adds for a form the engine already normalized: an input that reads a field the form does not declare.
 *
 * @remarks The derivations passed every other check when the form was normalized, so only this one runs, over the normalized elements.
 */
export function derivationSourceIssues(form: DerivationForm, options: DerivationCheckOptions): FormValidationIssue[] {
	if (!options.strict) return [];
	const fields = indexSourceFields(form.steps, options.elements);
	return form.entries.flatMap((entry) =>
		fieldInputs(entry).flatMap(([name, source]) => {
			const { resolved, path } = resolveSource(source, fields);
			const issue = fields.fields.has(path)
				? undefined
				: unknownSource(form, entry, name, source, resolved, options);
			return issue ? [issue] : [];
		}),
	);
}

const nodeLabel = (node: string): string => node.slice(2);

const cycleNode = (node: string): DerivationCycleNode =>
	node.startsWith('d:') ? { derivation: nodeLabel(node) } : { field: nodeLabel(node) };

/**
 * The graph a derivation cycle is searched in: each node is a derivation (`d:id`) or a field (`f:path`), and an edge
 * means the node reads the other.
 *
 * @remarks
 * A derivation reads the fields and derivations its `inputs` name. A field reads the derivation its `defaultValue`
 * references, the fields its constraints (and its step's and its containers') read, since they decide whether it takes
 * part and an input reads participation-filtered values, and the container it sits in.
 */
function readingGraph(form: DerivationForm, fields: SourceFields): Map<string, GraphEdge[]> {
	const byId = new Set(form.entries.map(({ item }) => item.id));
	const edges = new Map<string, GraphEdge[]>();
	const add = (from: string, edge: GraphEdge) => edges.set(from, [...(edges.get(from) ?? []), edge]);
	const fieldNode = (source: string, relativeTo?: string): string | undefined => {
		const path = withoutRowIndexes(resolveFieldRef(source, relativeTo));
		return fields.fields.has(path) ? `f:${path}` : undefined;
	};
	const constraintSources = (constraints: unknown, relativeTo?: string): string[] =>
		(Array.isArray(constraints) ? constraints : []).flatMap((authored: unknown) => {
			const parsed = z.safeParse(ConstraintLogicSchema, authored);
			const node = parsed.success ? fieldNode(parsed.data.field, relativeTo) : undefined;
			return node ? [node] : [];
		});

	for (const entry of form.entries) {
		for (const [name, source] of Object.entries(entry.item.inputs)) {
			const to = isDerivedReference(source)
				? byId.has(source.$from)
					? `d:${source.$from}`
					: undefined
				: fieldNode(source);
			if (to) add(`d:${entry.item.id}`, { to, input: name });
		}
	}
	for (const [path, element] of fields.fields) {
		const node = `f:${path}`;
		const bound = 'defaultValue' in element ? element.defaultValue : undefined;
		if (isDerivedReference(bound) && byId.has(bound.$from)) add(node, { to: `d:${bound.$from}` });
		const authored = 'constraints' in element ? element.constraints : undefined;
		for (const to of constraintSources(authored, path)) add(node, { to });
		const parent = path.includes('.') ? path.slice(0, path.lastIndexOf('.')) : undefined;
		if (parent !== undefined && fields.fields.has(parent)) add(node, { to: `f:${parent}` });
	}
	for (const step of fields.steps) {
		const sources = constraintSources(step.constraints);
		for (const { path } of walkNamedElements(step.configs)) for (const to of sources) add(`f:${path}`, { to });
	}
	return edges;
}

function cycleIssues(form: DerivationForm, fields: SourceFields): FormValidationIssue[] {
	const indexOf = new Map(form.entries.map((entry) => [`d:${entry.item.id}`, entry.index]));
	const cycles = findCycles(
		readingGraph(form, fields),
		form.entries.map(({ item }) => `d:${item.id}`),
	);
	return cycles.flatMap(({ nodes, at }) => {
		const index = indexOf.get(at.from);
		if (index === undefined) return [];
		const chain = [...nodes, nodes[0] ?? ''].map((node) =>
			node.startsWith('d:') ? nodeLabel(node) : `field ${nodeLabel(node)}`,
		);
		return [
			codedIssue(
				['derivations', index, 'inputs', at.input],
				`Derivations read each other in a cycle: ${chain.join(' -> ')}. A derivation cannot depend on its own result, so none of them could be computed.`,
				'forms/derivation-cycle',
				{ cycle: nodes.map(cycleNode) },
			),
		];
	});
}

/** Every `$from` a value holds, at any depth. */
function collectReferences(value: unknown, into: Set<string>): void {
	if (isDerivedReference(value)) into.add(value.$from);
	else if (Array.isArray(value)) for (const item of value) collectReferences(item, into);
	else if (isObject(value)) for (const item of Object.values(value)) collectReferences(item, into);
}

/**
 * The issues of the derivations of a form that need its elements: the references, the input names, the sources, the paths
 * and the cycles. Warnings are logged once per engine and form.
 *
 * @remarks
 * Only what the document shows is checked here: a `$from` that names no derivation, an input name the derivation's `input`
 * schema does not declare (or leaves out), a source that names no field (a warning, an issue under `strict`) or sits
 * in an array row, a kind of value the input cannot take, a `path` that names no member of the answer, and a cycle through
 * inputs, defaults and constraints. A check that needs a schema's keys reads its JSON Schema and is skipped when the
 * schema has none; the id is then in `unchecked`. Whether an answer fits the prop it feeds needs the data, and is a
 * result at run time.
 */
export function derivationIssues(form: DerivationForm, options: DerivationCheckOptions): DerivationChecks {
	const { elements: registry } = options;
	const fields = indexSourceFields(form.steps, registry);
	const byId = new Map(form.entries.map((entry) => [entry.item.id, entry]));
	const issues: FormValidationIssue[] = [];
	const unchecked = new Set<string>();

	for (const entry of form.entries) {
		const { item, registration } = entry;
		const declared = declaredInputs(registration.input);
		if (!declared) unchecked.add(item.id);
		else {
			for (const name of declared.required) {
				if (Object.hasOwn(item.inputs, name)) continue;
				issues.push(
					codedIssue(
						['derivations', entry.index, 'inputs'],
						`Derivation '${item.id}' needs the input '${name}'. Its inputs are ${declared.names.join(', ')}.`,
						'forms/derivation-inputs',
						{ derivation: item.id, name, reason: 'missing', declared: [...declared.names] },
					),
				);
			}
			for (const name of Object.keys(item.inputs)) {
				if (declared.names.includes(name)) continue;
				issues.push(
					codedIssue(
						inputPath(entry, name),
						`Derivation '${item.id}' has no input '${name}'. Its inputs are ${declared.names.join(', ')}.`,
						'forms/derivation-inputs',
						{ derivation: item.id, name, reason: 'extra', declared: [...declared.names] },
					),
				);
			}
		}

		for (const [name, source] of Object.entries(item.inputs)) {
			const at = inputPath(entry, name);
			if (isDerivedReference(source)) {
				if (!form.ids.has(source.$from)) {
					issues.push(
						codedIssue(
							[...at, '$from'],
							`Input '${name}' of derivation '${item.id}' reads the result of '${source.$from}', which names no derivation of the form.`,
							'forms/unknown-derivation',
							{ id: source.$from },
						),
					);
					continue;
				}
				const target = byId.get(source.$from);
				if (
					target &&
					source.path !== undefined &&
					outputMember(target.registration.output, source.path) === 'missing'
				) {
					issues.push(
						codedIssue(
							[...at, 'path'],
							`Input '${name}' of derivation '${item.id}' reads '${source.path}' of the result of '${source.$from}', and its answer has no such member.`,
							'forms/derivation-path',
							{ derivation: item.id, from: source.$from, path: source.path },
						),
					);
				}
				continue;
			}
			const { resolved, path, inRow } = resolveSource(source, fields);
			if (inRow) {
				issues.push(
					codedIssue(
						at,
						`Input '${name}' of derivation '${item.id}' reads '${source}', which is inside an array row: a row has no one value to read, so read the list itself.`,
						'forms/derivation-row',
						{ derivation: item.id, input: name, field: source },
					),
				);
				continue;
			}
			const element = fields.fields.get(path);
			if (!element) {
				const issue = unknownSource(form, entry, name, source, resolved, options);
				if (issue) issues.push(issue);
				continue;
			}
			const types = valueTypesOf(element, registry, fields.sourceOf(element).schema);
			const member = declared?.types.get(name);
			if (!types || !member) {
				unchecked.add(item.id);
			} else if (!acceptsTypes(types, member)) {
				issues.push(
					codedIssue(
						at,
						`Input '${name}' of derivation '${item.id}' reads '${source}', which holds ${types.join(' or ')}, and the input takes ${member.join(' or ')}.`,
						'forms/derivation-input-kind',
						{ derivation: item.id, input: name, field: source, fieldTypes: types, expected: [...member] },
					),
				);
			}
		}
	}

	issues.push(...cycleIssues(form, fields));

	const read = new Set<string>();
	for (const { item } of form.entries) {
		for (const source of Object.values(item.inputs))
			if (isDerivedReference(source) && source.$from !== item.id) read.add(source.$from);
	}
	for (const step of fields.steps) collectReferences(step.configs, read);
	for (const { item, index } of form.entries) {
		if (read.has(item.id)) continue;
		warnOnce(
			options.owner,
			form.id,
			`${formatIssuePath(['derivations', index])}: Derivation '${item.id}' is read by no other derivation and no element, so only getDerived reads its result.`,
		);
	}
	return { issues, unchecked };
}
