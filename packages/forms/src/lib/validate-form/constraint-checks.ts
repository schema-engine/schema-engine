import type { StandardSchemaV1 } from '@standard-schema/spec';
import * as z from 'zod/mini';
import { formatIssuePath } from '@schema-engine/registry';
import { logger } from '../logger.js';
import { ConstraintLogicSchema, type ReadonlyConstraint } from '../../schemas/base-field.js';
import { containerKindOf } from '../container-kind-of.js';
import { resolveFieldRef } from '../field-ref.js';
import { valueJsonSchema, valueSchemaOf } from '../value-json-schema.js';
import { walkNamedElements } from '../field-scope.js';
import { issueAt, type FormValidationIssue, type Path } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import { fromSchemaIssues } from './schema-issues.js';
import type { RetainedElement } from './parse-elements.js';

const ConstraintListSchema = z.array(ConstraintLogicSchema);

/**
 * The problems of an element's `constraints` as constraints, whatever the element's own schema says of them.
 *
 * @remarks
 * The engine reads `constraints` on every element, so it holds them to {@link ConstraintLogicSchema} itself, as it
 * holds `rules` to the registry: an element whose schema accepts any key still cannot carry `contains: [...]`.
 */
export function constraintSchemaIssues(config: object, path: Path): FormValidationIssue[] {
	if (!('constraints' in config) || config.constraints === undefined) return [];
	const result = z.safeParse(ConstraintListSchema, config.constraints);
	return result.success ? [] : fromSchemaIssues(result.error.issues, [...path, 'constraints']);
}

/** What a field's value is, as far as its registration says: a list, text, a number or boolean, or one value of those. */
type ValueKind = 'list' | 'text' | 'scalar' | 'one';

const SCALAR_TYPES = new Set(['string', 'number', 'integer', 'boolean']);

/**
 * The kind of value an element holds: a list for a container of rows, else what its value schema's JSON Schema says.
 *
 * @remarks
 * `undefined` when the registration does not say: no value schema, one with no JSON Schema or one that cannot be
 * written as one (its converter throws), or a JSON Schema that is none of the three, such as a union with `null`.
 */
function valueKindOf(element: object, registry: ValidateFormOptions['elements']): ValueKind | undefined {
	const registration =
		'$type' in element && typeof element.$type === 'string' ? registry.get(element.$type) : undefined;
	if (containerKindOf(registration) === 'array') return 'list';
	const schema = valueSchemaOf(element, registry);
	let json: Record<string, unknown> | undefined;
	try {
		json = schema && valueJsonSchema(schema, 'input', { target: 'draft-2020-12' });
	} catch {
		return undefined;
	}
	const types = Array.isArray(json?.enum) ? json.enum.map((item) => typeof item) : [json?.type];
	if (types.length === 0) return undefined;
	if (types.every((type) => type === 'array')) return 'list';
	if (types.every((type) => type === 'string')) return 'text';
	if (types.every((type) => type !== 'string' && SCALAR_TYPES.has(String(type)))) return 'scalar';
	if (types.every((type) => SCALAR_TYPES.has(String(type)))) return 'one';
	return undefined;
}

/** Why `constraint` cannot hold meaningfully on a field of `kind`, or `undefined` when it can. */
function kindMismatch({ field, operator, value }: ReadonlyConstraint, kind: ValueKind): string | undefined {
	const listValue = Array.isArray(value);
	if (kind === 'list') {
		if ((operator === 'equals' || operator === 'not_equals') && !listValue) {
			const replacement = operator === 'equals' ? 'contains' : 'not_contains';
			return `Field '${field}' holds a list, so '${operator}' with one value compares a list with an item: use '${replacement}' to ask whether the list holds it, or compare with a list.`;
		}
		if (operator === 'in' || operator === 'not_in' || operator === 'greater_than' || operator === 'less_than') {
			return `Field '${field}' holds a list, and '${operator}' reads one value: use 'contains', 'contains_any' or 'contains_all' for a list.`;
		}
		return undefined;
	}
	if (operator === 'contains_any' || operator === 'contains_all') {
		return `Field '${field}' holds one value, and '${operator}' reads a list: use 'in' to ask whether the value is one of a list.`;
	}
	if ((operator === 'equals' || operator === 'not_equals') && listValue) {
		const replacement = operator === 'equals' ? 'in' : 'not_in';
		return `Field '${field}' holds one value, so '${operator}' with a list compares a value with a list: use '${replacement}' to ask whether it is one of the list.`;
	}
	if (kind === 'scalar' && (operator === 'contains' || operator === 'not_contains')) {
		return `Field '${field}' holds a number or a boolean, and '${operator}' reads text or a list: use 'equals' or 'in'.`;
	}
	return undefined;
}

interface CheckedStep {
	readonly elements: readonly RetainedElement[];
	readonly constraints?: readonly ReadonlyConstraint[];
}

/** Whether `schema` accepts `candidate`, or `undefined` when it cannot say synchronously (it throws, or is async). */
function accepts(schema: StandardSchemaV1, candidate: unknown): boolean | undefined {
	try {
		const result = schema['~standard'].validate(candidate);
		if (result instanceof Promise) {
			result.catch(() => undefined);
			return undefined;
		}
		return result.issues === undefined;
	} catch {
		return undefined;
	}
}

/** The empty values every optional field may hold: a submission keeps them, so a constraint may compare with them. */
const isEmptyValue = (value: unknown) => value === '' || value === null;

/**
 * The parts of a constraint's `value` that its source field could never hold, checked against the field's own value
 * schema (its registration's `value`, as the submission schema reads it).
 *
 * @remarks
 * `equals` and `not_equals` check the value itself, `in` and `not_in` each item, and on a list field `contains`,
 * `contains_any` and `contains_all` each item, as a one-item list the field's schema accepts. Text `contains` takes
 * text. `''` and `null` always pass, since every optional field may hold them. A schema that cannot answer is skipped.
 */
function valueIssues(
	{ field, operator, value }: ReadonlyConstraint,
	schema: StandardSchemaV1,
	kind: ValueKind | undefined,
	at: Path,
): FormValidationIssue[] {
	const never = (candidate: unknown, path: Path) =>
		issueAt(
			path,
			`Constraint '${operator}' reads '${field}', which can never hold ${JSON.stringify(candidate)}, so it never matches.`,
		);
	const check = (candidate: unknown, path: Path, wrap = false) =>
		isEmptyValue(candidate) || accepts(schema, wrap ? [candidate] : candidate) !== false
			? []
			: [never(candidate, path)];
	const items = (list: readonly unknown[], wrap: boolean) =>
		list.flatMap((item, index) => check(item, [...at, 'value', index], wrap));

	switch (operator) {
		case 'equals':
		case 'not_equals':
			return check(value, [...at, 'value']);
		case 'in':
		case 'not_in':
			return items(value, false);
		case 'contains':
		case 'not_contains':
			if (kind === 'list') return check(value, [...at, 'value'], true);
			return kind === 'text' && typeof value !== 'string'
				? [
						issueAt(
							[...at, 'value'],
							`Constraint '${operator}' reads '${field}', which holds text, and '${operator}' on text takes text.`,
						),
					]
				: [];
		case 'contains_any':
		case 'contains_all':
			return kind === 'list' ? items(value, true) : [];
		default:
			return [];
	}
}

/**
 * The warnings already logged, per owner.
 *
 * @remarks A renderer re-validates an inline raw config on every render, so a warning would otherwise repeat.
 */
const warnedSources = new WeakMap<object, Set<string>>();

/** A value path without its row indexes (`contacts.0.email` is `contacts.email`), as the field walk keys fields. */
const withoutRowIndexes = (path: string) =>
	path
		.split('.')
		.filter((segment) => !/^\d+$/.test(segment))
		.join('.');

/**
 * The constraints that read no field, whose operator does not read the kind of value their source field holds, or
 * whose `value` the source field could never hold.
 *
 * @remarks
 * A source resolves as at run time ({@link resolveFieldRef}): a bare name is a sibling of the element that carries the
 * constraint, and a dotted name is absolute from the form root. Paths are read without row indexes, so a row's
 * constraint reads its own row's sibling, and `$.` anchors a name at the root. A source the config declares no field
 * for is a warning, logged once per form and message, not an issue: a host may render a field the config does not
 * declare (React's `useFormField`), and the constraint then reads it. A step constraint's is left to the step check,
 * which refuses it, since a step reads only fields of earlier steps. Then, where the registration says it: a list field (a checkbox group, a
 * multiple select, an array of rows) never answers `equals` or `not_equals` with one value, `in`, `not_in` or the
 * comparisons; a one-value field never answers `contains_any`, `contains_all`, or `equals` and `not_equals` with a
 * list; a number or boolean field never answers `contains` or `not_contains`. That is an issue at `operator`, and the
 * value is checked only when the operator fits ({@link valueIssues}). A constraint that fails its own schema is
 * skipped ({@link constraintSchemaIssues} reports it). Kinds and value schemas are read only for the fields a
 * constraint reads.
 */
export function constraintSourceIssues(
	form: { readonly id: string; readonly steps: readonly CheckedStep[] },
	{ elements: registry, owner }: Pick<ValidateFormOptions, 'elements' | 'owner'>,
): FormValidationIssue[] {
	const { steps } = form;
	const warned = warnedSources.get(owner) ?? new Set<string>();
	warnedSources.set(owner, warned);
	const warn = (message: string) => {
		const key = `${form.id}\n${message}`;
		if (warned.has(key)) return;
		warned.add(key);
		logger.warn(`Form '${form.id}': ${message}`);
	};
	const documentPaths = new Map<object, Path>();
	const remember = ({ config, path, children }: RetainedElement): void => {
		documentPaths.set(config, path);
		children.forEach(remember);
	};
	const walks = steps.map((step) => {
		step.elements.forEach(remember);
		return walkNamedElements(
			step.elements.map(({ config }) => config),
			'',
			true,
		);
	});

	const fields = new Map<string, object>();
	for (const { path, element } of walkNamedElements(
		steps.flatMap((step) => step.elements.map(({ config }) => config)),
	)) {
		if (!fields.has(path)) fields.set(path, element);
	}
	const kinds = new Map<object, ValueKind | undefined>();
	const kindOf = (element: object): ValueKind | undefined => {
		if (!kinds.has(element)) kinds.set(element, valueKindOf(element, registry));
		return kinds.get(element);
	};

	const issues: FormValidationIssue[] = [];
	const check = (constraints: unknown, fieldPath: string | undefined, carrier: Path, onStep: boolean) => {
		if (!Array.isArray(constraints)) return;
		constraints.forEach((authored: unknown, index) => {
			const parsed = z.safeParse(ConstraintLogicSchema, authored);
			if (!parsed.success) return;
			const constraint = parsed.data;
			const at = [...carrier, 'constraints', index];
			const sourcePath = resolveFieldRef(constraint.field, fieldPath);
			const source = fields.get(withoutRowIndexes(sourcePath));
			if (!source) {
				if (!onStep) {
					warn(
						`${formatIssuePath([...at, 'field'])}: Constraint '${constraint.operator}' reads '${constraint.field}', which resolves to '${sourcePath}', and the form declares no field there, so it reads no value unless the host renders that field itself. A bare name is a sibling of the element that carries the constraint, a dotted name is a path from the form root, and '$.' anchors a name at the root ('$.${constraint.field}').`,
					);
				}
				return;
			}
			const kind = kindOf(source);
			const mismatch = kind && kindMismatch(constraint, kind);
			if (mismatch) {
				issues.push(issueAt([...at, 'operator'], mismatch));
				return;
			}
			const schema = valueSchemaOf(source, registry);
			if (schema) issues.push(...valueIssues(constraint, schema, kind, at));
		});
	};
	steps.forEach((step, index) => {
		check(step.constraints, undefined, ['steps', index], true);
		for (const { path, element } of walks[index] ?? []) {
			const at = documentPaths.get(element);
			if (at && 'constraints' in element) check(element.constraints, path, at, false);
		}
	});
	return issues;
}
