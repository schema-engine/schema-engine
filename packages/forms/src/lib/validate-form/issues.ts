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
 * `minimum`, `values`, `expected` or `keys`. An issue the checks of `validate-form` find themselves carries a
 * {@link FormConfigIssueCode} and the offending data as `params` ({@link FormConfigIssue}); the grid and appearance
 * checks do not yet, and forms' own schema refinements (`style`, a masked input's mask) carry Zod's `custom`. A
 * consumer that
 * only reads `message` and `path` is unaffected, and the shape still satisfies the Standard Schema issue
 * the YAML layer takes.
 */
export interface FormValidationIssue {
	readonly message: string;
	readonly path: ReadonlyArray<PropertyKey>;
	readonly code?: string;
	readonly params?: Readonly<Record<string, unknown>>;
}

/** What a constraint's source field holds, as forms reads its registration: see `forms/constraint-kind`. */
export type ConstraintSourceKind = 'rows' | 'list' | 'text' | 'boolean' | 'scalar' | 'one';

/**
 * The `params` of each code an issue forms finds itself in a form config carries, keyed by the code.
 *
 * @remarks
 * The codes and their params are stable: a host words a refusal from them, and the English `message` may be reworded.
 *
 * - `forms/reserved-segment`: a field name segment or payload key the engine reserves (it starts with `__`, such as
 *   `__metadata`, or is `__proto__`, `constructor`, `prototype` or, in a name, `$`). `name` is set on a field name,
 *   `key` on a payload key.
 * - `forms/digit-segment`: an all-digit field name segment, which reads as a row index.
 * - `forms/payload-names-field`: a payload key that is also a field.
 * - `forms/duplicate-element-id`: an element id an earlier element of the form already has, in any step and at any
 *   depth (a step and an element may share one).
 * - `forms/duplicate-rule-id`: a rule id another rule of the same element already has.
 * - `forms/first-step-constraints`: the first step has constraints.
 * - `forms/step-constraint-source`: a step constraint reads a field that no earlier step holds outside an array row.
 * - `forms/unresolved-constraint-source`: under `strict`, a constraint reads a field the form does not declare;
 *   `resolved` is the path `field` resolves to.
 * - `forms/constraint-kind`: the operator does not read the kind of value the source field holds: `rows` (a list of
 *   records), `list`, `text`, `boolean`, `scalar` (a number or a boolean) or `one` (one value of those). `use` lists
 *   the operators to use instead.
 * - `forms/constraint-value`: the source field can never hold the value, so the constraint never matches. `value` is
 *   the item that fails for `in`, `not_in`, `contains_any` and `contains_all`, else the constraint's value.
 * - `forms/constraint-text-value`: `contains` or `not_contains` on a text field with a value that is not text.
 * - `forms/contradictory-bounds`: a lower bound above its upper one, as `lowerKey` (`min`, `minLength`, ...) and its
 *   `upperKey`.
 * - `forms/no-child-path`: `elements` on an element that declares no child path.
 * - `forms/rule-not-built`: a validation rule's handler threw while it was built, with the thrown message as `reason`.
 * - `forms/recipe-step-count`: the view's recipe does not take the form's number of steps.
 * - `forms/foreign-normalized`: the config was normalized by another engine.
 */
export interface FormConfigIssueParams {
	'forms/reserved-segment': { segment: string; name?: string; key?: string };
	'forms/digit-segment': { segment: string; name: string };
	'forms/payload-names-field': { key: string };
	'forms/duplicate-step-id': { id: string };
	'forms/duplicate-element-id': { id: string };
	'forms/duplicate-rule-id': { id: string };
	'forms/first-step-constraints': Record<string, never>;
	'forms/step-constraint-source': { step: string; field: string };
	'forms/unresolved-constraint-source': { field: string; operator: string; resolved: string };
	'forms/constraint-kind': { field: string; operator: string; kind: ConstraintSourceKind; use: string[] };
	'forms/constraint-value': { field: string; operator: string; value: unknown };
	'forms/constraint-text-value': { field: string; operator: string; value: unknown };
	'forms/contradictory-bounds': { type: string; lowerKey: string; lower: number; upperKey: string; upper: number };
	'forms/no-child-path': { type: string };
	'forms/rule-not-built': { type: string; reason: string };
	'forms/recipe-step-count': { recipe: string; kind: 'single-step' | 'wizard'; steps: number };
	'forms/no-steps': Record<string, never>;
	'forms/foreign-normalized': { formId: string };
}

/** The code of an issue forms finds itself in a form config: a key of {@link FormConfigIssueParams}. */
export type FormConfigIssueCode = keyof FormConfigIssueParams;

/**
 * An issue forms finds itself, narrowed by its `code`, so a `switch` on `issue.code` types `issue.params`.
 *
 * @remarks Check that `code` starts with `forms/` before reading a {@link FormValidationIssue} as one.
 */
export type FormConfigIssue = {
	[Code in FormConfigIssueCode]: FormValidationIssue & {
		readonly code: Code;
		readonly params: FormConfigIssueParams[Code];
	};
}[FormConfigIssueCode];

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
export function codedIssue<Code extends FormConfigIssueCode>(
	path: Path,
	message: string,
	code: Code,
	params: FormConfigIssueParams[Code],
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
