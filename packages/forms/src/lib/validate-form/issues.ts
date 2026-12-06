import type { FormTaggedConfig } from '../../schemas/form-config.js';
import { ELEMENT_CHILDREN_KEY } from '../element-children.js';

/**
 * One problem found while validating a form, shaped like a Standard Schema issue.
 *
 * @remarks
 * `path` names the config key the issue is about, in object keys and array indexes, for example
 * `['steps', 0, 'elements', 2, 'grid', 'width']`. An issue about the whole form has the path `[]`.
 * A path is always plain keys, so a `PathSegment` from a schema issue is flattened to its key.
 *
 * `code` and `params` let a host word an issue in its own language from the code and its parameters
 * rather than from the English `message`. On an issue a schema reported, `code` is the schema library's
 * own (`too_small`, `invalid_value`, `invalid_type`, `invalid_format`, `unrecognized_keys` for Zod) or the
 * registry's (`registry/unregistered-type`), and `params` holds the details that code reports, such as
 * `minimum`, `values`, `expected` or `keys`. An issue forms finds itself carries a {@link FormConfigIssueCode}
 * and the offending data as `params`. The grid and appearance checks carry no code yet. A consumer that
 * only reads `message` and `path` is unaffected, and the shape still satisfies the Standard Schema issue
 * the YAML layer takes.
 */
export interface FormValidationIssue {
	readonly message: string;
	readonly path: ReadonlyArray<PropertyKey>;
	readonly code?: string;
	readonly params?: Readonly<Record<string, unknown>>;
}

/**
 * The code of an issue forms finds itself in a form config, with the `params` it carries.
 *
 * @remarks
 * - `forms/reserved-segment`: a field name segment or payload key the engine reserves (it starts with `__`, such as
 *   `__metadata`, or is `__proto__`, `constructor`, `prototype` or, in a name, `$`). `{ segment, name? }`, `name` on a
 *   field name.
 * - `forms/digit-segment`: an all-digit field name segment, which reads as a row index. `{ segment, name }`.
 * - `forms/payload-names-field`: a payload key that is also a field. `{ key }`.
 * - `forms/duplicate-step-id`: `{ id }`.
 * - `forms/first-step-constraints`: the first step has constraints. `{}`.
 * - `forms/step-constraint-source`: a step constraint reads a field that no earlier step holds outside an array row.
 *   `{ step, field }`.
 * - `forms/constraint-kind`: the operator does not read the kind of value the source field holds. `{ field,
 *   operator, kind, use }`: `kind` is `rows` (a list of records), `list`, `text`, `boolean`, `scalar` (a number or a
 *   boolean) or `one` (one value of those), and `use` the operators to use instead.
 * - `forms/constraint-value`: the source field can never hold the value, so the constraint never matches. `{ field,
 *   operator, value }`, `value` the one item when the value is a list.
 * - `forms/constraint-text-value`: `contains` or `not_contains` on a text field with a value that is not text.
 *   `{ field, operator, value }`.
 * - `forms/contradictory-bounds`: a lower bound above its upper one. `{ type, lowerKey, lower, upperKey, upper }`.
 * - `forms/no-child-path`: `elements` on an element that declares no child path. `{ type }`.
 * - `forms/recipe-step-count`: the view's recipe does not take the form's number of steps. `{ recipe, kind, steps }`.
 * - `forms/no-steps`: the form has no step. `{}`.
 * - `forms/foreign-normalized`: the config was normalized by another engine. `{ formId }`.
 */
export type FormConfigIssueCode =
	| 'forms/reserved-segment'
	| 'forms/digit-segment'
	| 'forms/payload-names-field'
	| 'forms/duplicate-step-id'
	| 'forms/first-step-constraints'
	| 'forms/step-constraint-source'
	| 'forms/constraint-kind'
	| 'forms/constraint-value'
	| 'forms/constraint-text-value'
	| 'forms/contradictory-bounds'
	| 'forms/no-child-path'
	| 'forms/recipe-step-count'
	| 'forms/no-steps'
	| 'forms/foreign-normalized';

/** What {@link safeValidateFormConfig} returns: the normalized form, or the issues found. */
export type FormValidationResult<T> = { success: true; data: T } | { success: false; issues: FormValidationIssue[] };

export type Path = ReadonlyArray<PropertyKey>;

export function issueAt(
	path: Path,
	message: string,
	schemaIssue?: Pick<FormValidationIssue, 'code' | 'params'>,
): FormValidationIssue {
	return schemaIssue?.code === undefined ? { path, message } : { path, message, ...schemaIssue };
}

/** An issue forms finds itself, with its code and the offending data. */
export function codedIssue(
	path: Path,
	message: string,
	code: FormConfigIssueCode,
	params: Readonly<Record<string, unknown>> = {},
): FormValidationIssue {
	return { path, message, code, params };
}

export function childPath(parent: Path, index: number): Path {
	return [...parent, ELEMENT_CHILDREN_KEY, index];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; issues: FormValidationIssue[] };

export function isTaggedConfig(value: unknown): value is FormTaggedConfig {
	return typeof value === 'object' && value !== null && '$type' in value && typeof value.$type === 'string';
}
