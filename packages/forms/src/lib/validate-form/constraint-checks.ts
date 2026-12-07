import type { StandardSchemaV1 } from '@standard-schema/spec';
import * as z from 'zod/mini';
import { formatIssuePath } from '@schema-engine/registry';
import { logger } from '../logger.js';
import { ConstraintLogicSchema, isComparisonOperator, type ReadonlyConstraint } from '../../schemas/base-field.js';
import { containerKindOf } from '../container-kind-of.js';
import { resolveFieldRef } from '../field-ref.js';
import { valueJsonSchema, valueSchemaOf } from '../value-json-schema.js';
import { getElementId, getElementName, usesScalarArrayItem, walkNamedElements } from '../field-scope.js';
import { getElementChildren, withElementChildren } from '../element-children.js';
import { markNormalizedElementConfig } from '../normalized-form-config.js';
import type { ElementConfig } from '../../schemas/field-config.js';
import { isRowIndexSegment } from '../reserved-path-keys.js';
import { codedIssue, type ConstraintSourceKind, type FormValidationIssue, type Path } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import { fromSchemaIssues, unknownElementKeyIssues } from './schema-issues.js';
import type { RetainedElement, RetainedStep } from './parse-elements.js';

const ConstraintListSchema = z.array(ConstraintLogicSchema);

/**
 * The problems of an element's `constraints` as constraints, whatever the element's own schema says of them.
 *
 * @remarks
 * The engine reads `constraints` on every element, so it holds them to {@link ConstraintLogicSchema} itself, as it
 * holds `rules` to the registry: an element whose schema accepts any key still cannot carry `contains: [...]`. An
 * unknown key of a constraint is `forms/unknown-element-key`, as when the element's own schema reports it.
 */
export function constraintSchemaIssues(config: object, path: Path): FormValidationIssue[] {
	if (!('constraints' in config) || config.constraints === undefined) return [];
	const result = z.safeParse(ConstraintListSchema, config.constraints);
	if (result.success) return [];
	const type = '$type' in config && typeof config.$type === 'string' ? config.$type : '';
	return fromSchemaIssues(unknownElementKeyIssues(result.error.issues, type), [...path, 'constraints']);
}

/**
 * What a field's value is, as far as its registration says: a list of values, a list of records (`rows`), text, a
 * boolean, a number or boolean (`scalar`), or one value of those (`one`).
 */
type ValueKind = ConstraintSourceKind;

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

const SCALAR_TYPES = new Set(['string', 'number', 'integer', 'boolean']);

/**
 * The kind of value an element holds: for a container of rows a list, or `rows` when its rows are records
 * ({@link usesScalarArrayItem}), else what its value schema's JSON Schema says.
 *
 * @remarks
 * `undefined` when the registration does not say: no value schema, one with no JSON Schema or one that cannot be
 * written as one (its converter throws), or a JSON Schema that is none of the three, such as a union with `null`.
 */
function valueKindOf(
	element: object,
	registry: ValidateFormOptions['elements'],
	schema: StandardSchemaV1 | undefined,
): ValueKind | undefined {
	const registration =
		'$type' in element && typeof element.$type === 'string' ? registry.get(element.$type) : undefined;
	if (containerKindOf(registration) === 'array') {
		return usesScalarArrayItem(element, getElementChildren(element)?.filter(isObject) ?? []) ? 'list' : 'rows';
	}
	let json: Record<string, unknown> | undefined;
	try {
		json = schema && valueJsonSchema(schema, 'input', { target: 'draft-2020-12' });
	} catch {
		return undefined;
	}
	const types = Array.isArray(json?.enum) ? json.enum.map((item) => typeof item) : [json?.type].flat();
	if (types.length === 0) return undefined;
	if (types.every((type) => type === 'array')) {
		const items = json?.items;
		return isObject(items) && 'type' in items && items.type === 'object' ? 'rows' : 'list';
	}
	if (types.every((type) => type === 'string')) return 'text';
	if (types.every((type) => type === 'boolean')) return 'boolean';
	if (types.every((type) => type !== 'string' && SCALAR_TYPES.has(String(type)))) return 'scalar';
	if (types.every((type) => SCALAR_TYPES.has(String(type)))) return 'one';
	return undefined;
}

/** Why `constraint` cannot hold meaningfully on a field of `kind`, and the operators to use instead, or `undefined` when it can. */
function kindMismatch(
	{ field, operator, value }: ReadonlyConstraint,
	kind: ValueKind,
): { message: string; use: string[] } | undefined {
	const listValue = Array.isArray(value);
	if (kind === 'rows') {
		const answers =
			operator === 'is_empty' ||
			operator === 'is_not_empty' ||
			((operator === 'equals' || operator === 'not_equals') && listValue && value.length === 0);
		return answers
			? undefined
			: {
					message: `Field '${field}' holds a list of records, so '${operator}' never matches: the operators compare items of a list of values (text, numbers or booleans), and a record is none. Use 'is_empty' or 'is_not_empty'.`,
					use: ['is_empty', 'is_not_empty'],
				};
	}
	if (kind === 'list') {
		if ((operator === 'equals' || operator === 'not_equals') && !listValue) {
			const replacement = operator === 'equals' ? 'contains' : 'not_contains';
			return {
				message: `Field '${field}' holds a list, so '${operator}' with one value compares a list with an item: use '${replacement}' to ask whether the list holds it, or compare with a list.`,
				use: [replacement],
			};
		}
		if (operator === 'in' || operator === 'not_in' || isComparisonOperator(operator)) {
			return {
				message: `Field '${field}' holds a list, and '${operator}' reads one value: use 'contains', 'contains_any' or 'contains_all' for a list.`,
				use: ['contains', 'contains_any', 'contains_all'],
			};
		}
		return undefined;
	}
	if (operator === 'contains_any' || operator === 'contains_all') {
		return {
			message: `Field '${field}' holds one value, and '${operator}' reads a list: use 'in' to ask whether the value is one of a list.`,
			use: ['in'],
		};
	}
	if ((operator === 'equals' || operator === 'not_equals') && listValue) {
		const replacement = operator === 'equals' ? 'in' : 'not_in';
		return {
			message: `Field '${field}' holds one value, so '${operator}' with a list compares a value with a list: use '${replacement}' to ask whether it is one of the list.`,
			use: [replacement],
		};
	}
	if (kind === 'boolean' && isComparisonOperator(operator)) {
		return {
			message: `Field '${field}' holds a boolean, and '${operator}' compares numbers: use 'equals'.`,
			use: ['equals'],
		};
	}
	if ((kind === 'scalar' || kind === 'boolean') && (operator === 'contains' || operator === 'not_contains')) {
		return {
			message: `Field '${field}' holds a number or a boolean, and '${operator}' reads text or a list: use 'equals' or 'in'.`,
			use: ['equals', 'in'],
		};
	}
	return undefined;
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
 * `not_contains`, `contains_any` and `contains_all` each item, as a one-item list the field's schema accepts. On a text
 * field `contains` and `not_contains` take text. An empty value passes where it is compared with the field's whole
 * value, since every optional field may hold it: `''` or `null` for `equals` and `not_equals`, and an `''` item of `in`
 * and `not_in`. An item asked of a list field is checked even when it is empty. A schema that cannot answer is skipped.
 */
function valueIssues(
	{ field, operator, value }: ReadonlyConstraint,
	schema: StandardSchemaV1,
	kind: ValueKind | undefined,
	at: Path,
): FormValidationIssue[] {
	const never = (candidate: unknown, path: Path) =>
		codedIssue(
			path,
			`Constraint '${operator}' reads '${field}', which can never hold ${JSON.stringify(candidate)}, so it never matches.`,
			'forms/constraint-value',
			{ field, operator, value: candidate },
		);
	const check = (candidate: unknown, path: Path, wrap = false) =>
		(!wrap && isEmptyValue(candidate)) || accepts(schema, wrap ? [candidate] : candidate) !== false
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
						codedIssue(
							[...at, 'value'],
							`Constraint '${operator}' reads '${field}', which holds text, and '${operator}' on text takes text.`,
							'forms/constraint-text-value',
							{ field, operator, value },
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
		.filter((segment) => !isRowIndexSegment(segment))
		.join('.');

/** A constraint's source field as the checks read it: the kind of value it holds and its value schema. */
interface SourceField {
	readonly kind: ValueKind | undefined;
	readonly schema: StandardSchemaV1 | undefined;
}

/**
 * The issues of constraints whose operator does not read the kind of value their source field holds
 * ({@link kindMismatch}), or whose `value` the source field could never hold ({@link valueIssues}).
 *
 * @remarks
 * A source resolves with {@link resolveFieldRef}, as at run time, and is looked up without row indexes, so a row's
 * constraint finds its own row's sibling. Elements are read with the container kind their registration gives them, as
 * the normalized form marks them, so a list of values is one field whose item is no source of its own, a list of lists
 * is a list, and a bare name on the item of a list of values resolves inside its row (`tags.0`), as at run time. A source the config declares no field
 * for is a warning, logged once per owner, form and message, not an issue: a host may render a field the config does
 * not declare (React's `useFormField`), and the constraint then reads it; under `strict` it is an issue at the
 * constraint's `field`, with the same message, and nothing is logged. A step constraint's missing source is left to
 * the step check, which refuses it. A constraint that fails its own schema is skipped ({@link constraintSchemaIssues}
 * reports it), and kinds and value schemas are read only for the fields a constraint reads. An element with constraints
 * and neither a `name` nor an `id` is `forms/constraints-without-key`: the form keys what constraints decide by the
 * element's path, so they would never apply.
 */
export function constraintSourceIssues(
	form: { readonly id: string; readonly steps: readonly RetainedStep[] },
	{ elements: registry, owner, strict }: Pick<ValidateFormOptions, 'elements' | 'owner' | 'strict'>,
): FormValidationIssue[] {
	const warned = warnedSources.get(owner) ?? new Set<string>();
	warnedSources.set(owner, warned);
	const warn = (message: string) => {
		const key = `${form.id}\n${message}`;
		if (warned.has(key)) return;
		warned.add(key);
		logger.warn(`Form '${form.id}': ${message}`);
	};
	const documentPaths = new Map<object, Path>();
	const marked = ({ config, path, children }: RetainedElement): object => {
		const copy = markNormalizedElementConfig(
			(children.length > 0 ? withElementChildren(config, children.map(marked)) : config) as ElementConfig,
			containerKindOf(registry.get(config.$type)),
		);
		documentPaths.set(copy, path);
		return copy;
	};
	const steps = form.steps.map((step) => ({ ...step, configs: step.elements.map(marked) }));

	const fields = new Map<string, object>();
	for (const { path, element } of walkNamedElements(steps.flatMap(({ configs }) => configs))) {
		if (!fields.has(path)) fields.set(path, element);
	}
	const sources = new Map<object, SourceField>();
	const sourceOf = (element: object): SourceField => {
		let source = sources.get(element);
		if (!source) {
			const schema = valueSchemaOf(element, registry);
			source = { schema, kind: valueKindOf(element, registry, schema) };
			sources.set(element, source);
		}
		return source;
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
			const element = fields.get(withoutRowIndexes(sourcePath));
			if (!element) {
				if (!onStep) {
					const nested = !constraint.field.includes('.') && sourcePath !== constraint.field;
					const hint = nested
						? ` A bare name is a sibling of the element that declares the constraint; '$.${constraint.field}' names a top-level field.`
						: '';
					const message = `Constraint '${constraint.operator}' reads '${constraint.field}', which resolves to '${sourcePath}', and the form declares no field there, so it reads no value unless the host renders that field itself.${hint}`;
					if (strict) {
						issues.push(
							codedIssue([...at, 'field'], message, 'forms/unresolved-constraint-source', {
								field: constraint.field,
								operator: constraint.operator,
								resolved: sourcePath,
							}),
						);
					} else warn(`${formatIssuePath([...at, 'field'])}: ${message}`);
				}
				return;
			}
			const { kind, schema } = sourceOf(element);
			const mismatch = kind && kindMismatch(constraint, kind);
			if (mismatch) {
				issues.push(
					codedIssue([...at, 'operator'], mismatch.message, 'forms/constraint-kind', {
						field: constraint.field,
						operator: constraint.operator,
						kind,
						use: mismatch.use,
					}),
				);
				return;
			}
			if (schema) issues.push(...valueIssues(constraint, schema, kind, at));
		});
	};
	const unkeyed = (element: object, keyed: ReadonlySet<object>): void => {
		const constraints = 'constraints' in element ? element.constraints : undefined;
		if (Array.isArray(constraints) && constraints.length > 0 && !keyed.has(element)) {
			const type = '$type' in element && typeof element.$type === 'string' ? element.$type : '';
			if (!getElementName(element) && !getElementId(element)) {
				issues.push(
					codedIssue(
						[...(documentPaths.get(element) ?? []), 'constraints'],
						`Element '${type}' has constraints but no name or id, so they would never apply: give it an id.`,
						'forms/constraints-without-key',
						{ type },
					),
				);
			}
		}
		getElementChildren(element)
			?.filter(isObject)
			.forEach((child) => unkeyed(child, keyed));
	};
	steps.forEach((step, index) => {
		check(step.constraints, undefined, ['steps', index], true);
		const keyed = new Set<object>();
		for (const { path, element, arrayItemDepth = 0 } of walkNamedElements(step.configs, '', true)) {
			keyed.add(element);
			const at = documentPaths.get(element);
			const rowPath = `${path}${'.0'.repeat(arrayItemDepth)}`;
			if (at && 'constraints' in element) check(element.constraints, rowPath, at, false);
		}
		step.configs.forEach((element) => unkeyed(element, keyed));
	});
	return issues;
}
