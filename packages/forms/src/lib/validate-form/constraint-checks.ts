import * as z from 'zod/mini';
import { ConstraintLogicSchema, type ReadonlyConstraint } from '../../schemas/base-field.js';
import { containerKindOf } from '../container-kind-of.js';
import { resolveFieldRef } from '../field-ref.js';
import { valueJsonSchema } from '../value-json-schema.js';
import { getElementName, walkNamedElements } from '../field-scope.js';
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

/** What a field's value is, as far as its registration says: a list, or one value. */
type ValueKind = 'list' | 'one';

const SCALAR_TYPES = new Set(['string', 'number', 'integer', 'boolean']);

const isScalar = (value: unknown) => ['string', 'number', 'boolean'].includes(typeof value);

/**
 * The kind of value an element holds: a list for a container of rows, else what its value schema's JSON Schema says.
 *
 * @remarks
 * `undefined` when the registration does not say: no value schema, one with no JSON Schema or one that cannot be
 * written as one (its converter throws), or a JSON Schema that is neither an array nor a scalar, such as a union.
 */
function valueKindOf(element: object, registry: ValidateFormOptions['elements']): ValueKind | undefined {
	const registration =
		'$type' in element && typeof element.$type === 'string' ? registry.get(element.$type) : undefined;
	if (!registration) return undefined;
	if (containerKindOf(registration) === 'array') return 'list';
	const schema = 'value' in registration ? registration.value?.(element as never) : undefined;
	let json: Record<string, unknown> | undefined;
	try {
		json = schema && valueJsonSchema(schema, 'input', { target: 'draft-2020-12' });
	} catch {
		return undefined;
	}
	if (!json) return undefined;
	if (json.type === 'array') return 'list';
	if (typeof json.type === 'string' && SCALAR_TYPES.has(json.type)) return 'one';
	if (Array.isArray(json.enum) && json.enum.every(isScalar)) return 'one';
	return undefined;
}

/** Why `constraint` cannot hold meaningfully on a field of `kind`, or `undefined` when it can. */
function kindMismatch(constraint: ReadonlyConstraint, kind: ValueKind): string | undefined {
	const { field, operator, value } = constraint;
	const listValue = Array.isArray(value);
	if (kind === 'list') {
		if (operator === 'equals' || operator === 'not_equals') {
			if (listValue) return undefined;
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
	return undefined;
}

interface CheckedStep {
	readonly elements: readonly RetainedElement[];
	readonly constraints?: readonly ReadonlyConstraint[];
}

/**
 * The constraints whose operator does not read the kind of value its source field holds, where the registrations say it.
 *
 * @remarks
 * A list field (a checkbox group, a multiple select, an array of rows) answers `contains`, `contains_any`,
 * `contains_all`, `equals` with a list and the empty checks; `equals` with one value, `in` and the comparisons never
 * hold meaningfully on it. A one-value field never answers `contains_any`, `contains_all` or `equals` with a list. A
 * field whose kind the registration does not say is not checked. Sources resolve as at run time
 * ({@link resolveFieldRef}), with paths read without row indexes, so a row's constraint reads its own row's sibling.
 */
export function constraintKindIssues(
	steps: readonly CheckedStep[],
	registry: ValidateFormOptions['elements'],
): FormValidationIssue[] {
	const documentPaths = new Map<object, Path>();
	const remember = ({ config, path, children }: RetainedElement): void => {
		documentPaths.set(config, path);
		children.forEach(remember);
	};
	const configs = steps.map((step) => {
		step.elements.forEach(remember);
		return step.elements.map(({ config }) => config);
	});

	const kinds = new Map<string, ValueKind | undefined>();
	for (const { path, element } of walkNamedElements(configs.flat())) {
		if (!kinds.has(path) && getElementName(element)) kinds.set(path, valueKindOf(element, registry));
	}

	const issues: FormValidationIssue[] = [];
	const check = (constraints: readonly ReadonlyConstraint[] | undefined, fieldPath: string | undefined, at: Path) => {
		constraints?.forEach((constraint, index) => {
			if (!z.safeParse(ConstraintLogicSchema, constraint).success) return;
			const kind = kinds.get(resolveFieldRef(constraint.field, fieldPath));
			const message = kind && kindMismatch(constraint, kind);
			if (message) issues.push(issueAt([...at, 'constraints', index, 'operator'], message));
		});
	};
	steps.forEach((step, index) => {
		check(step.constraints, undefined, ['steps', index]);
		for (const { path, element, arrayItemDepth } of walkNamedElements(configs[index] ?? [], '', true)) {
			const at = documentPaths.get(element);
			if (arrayItemDepth || !at || !('constraints' in element)) continue;
			check(element.constraints as readonly ReadonlyConstraint[] | undefined, path, at);
		}
	});
	return issues;
}
