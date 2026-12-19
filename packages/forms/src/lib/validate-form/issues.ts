import type { LayoutIssueCode } from '@schema-engine/layout';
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
 * `minimum`, `values`, `expected` or `keys`. An issue forms finds itself, by its checks or its own schema
 * refinements, carries a {@link FormConfigIssueCode} and the offending data as `params` ({@link FormConfigIssue}); a
 * grid, appearance or recipe view issue that `@schema-engine/layout` finds carries layout's `LayoutIssueCode` and
 * params. A consumer that only reads `message` and `path` is unaffected, and the shape still satisfies the Standard
 * Schema issue the YAML layer takes.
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
 * - `forms/duplicate-step-id`: a step id an earlier step already has.
 * - `forms/duplicate-element-id`: an element id an earlier element of the form already has, in any step and at any
 *   depth (a step and an element may share one).
 * - `forms/duplicate-rule-id`: a rule id another rule of the same element already has, or a rule the element derives
 *   from its attributes (an OTP's `complete-code`) that the rule does not take the place of.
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
 * - `forms/constraints-without-key`: an element with `constraints` but neither a `name` nor an `id`, by which the form
 *   keys what they decide, so they would never apply. `type` is the element's `$type`.
 * - `forms/contradictory-bounds`: a lower bound above its upper one, as `lowerKey` (`min`, `minLength`, ...) and its
 *   `upperKey`.
 * - `forms/no-child-path`: `elements` on an element that declares no child path.
 * - `forms/unknown-element-key`: a key the element's schema does not declare, such as the lowercase `readonly`, on the
 *   element or in any object it holds, such as a choice option, a constraint or its `grid`; the issue's path ends at the
 *   key. Read from Zod's `unrecognized_keys`, so it covers every schema built on the strict `BaseFieldSchema`, and the
 *   engine's own check of `constraints` on an element whose schema is open.
 * - `forms/unknown-root-key`: a key at the top of the form that it does not declare, such as `screens`; the issue's path is
 *   the key. Zod's `unrecognized_keys` on the form's own strict shape.
 * - `forms/unknown-step-key`: a key of a step that it does not declare, such as `layout`; the issue's path ends at the key.
 * - `forms/rule-not-built`: a validation rule's handler threw while it was built, with the thrown message as `reason`.
 * - `forms/no-steps`: the form has no step.
 * - `forms/foreign-normalized`: the config was normalized by another engine.
 * - `forms/grid-width-and-column`: named widths (`keys`, `width` and `offset`) beside a raw `column`.
 * - `forms/grid-width-overflow`: a `width` and `offset` that span `tracks` of the `max` named-width tracks at `slot`.
 * - `forms/grid-area-in-container`: an `area` on a child of a container, which lays its children out without areas.
 * - `forms/grid-area-and-placement`: an `area` beside other placement `keys` (`width`, `offset`, `column`, `row`).
 * - `forms/subgrid-array`: an array that sets `subgrid`.
 * - `forms/subgrid-no-elements`: a `subgrid` with no children.
 * - `forms/grid-areas-and-tracks`: a grid's `areas` beside its track `keys` (`columns`, `minColumnWidth`).
 * - `forms/grid-areas-no-default`: `areas` per breakpoint without `default`.
 * - `forms/grid-widths-and-tracks`: a field's named widths in a grid that sets `keys` (`areas`, `columns`, ...).
 * - `forms/subgrid-in-areas`: a subgrid in a grid that draws `areas`.
 * - `forms/grid-area-without-areas`: an `area` in a grid that draws no `areas`.
 * - `forms/style-key`: a `style` key that is not a CSS custom property name (`--name`).
 * - `forms/style-value`: a `style` value with `;`, `{` or `}`.
 * - `forms/html-attributes`: `htmlAttributes` `keys` that are reserved control props or event handlers.
 * - `forms/mask-pattern`: a masked input's `mask` that is not a fixed-width pattern, for a `reason`: `line-break`,
 *   `trailing-escape`, `reserved-character` (with the `character`) or `no-slot`.
 * - `forms/mask-definition`: a `definitions` entry whose key or source is invalid, for a `reason`:
 *   `not-one-character`, `astral`, `reserved` or `not-regex` (not a Unicode-mode regular expression).
 * - `forms/extra-payload-key`: an async rule's `extraPayload` key that names what the rule sends itself.
 * - `forms/invalid-pattern`: a rule's regular expression (the `value` of `pattern`, the `pattern` of `email`, the
 *   `protocol` or `hostname` of `url`) that is not a Unicode-mode regular expression.
 * - `forms/invalid-time-zone`: a `minDate` or `maxDate` rule's `timeZone` that the runtime does not know as an IANA
 *   time zone.
 * - `forms/empty-option-value`: a choice option whose `value` is `''`.
 * - `forms/duplicate-option-value`: a choice option whose `value`, as text, an earlier option of the list already has
 *   (`1` and `'1'` collide), at the later option.
 * - `forms/derivation-cycle`: the inputs of derivations lead back to one of them, directly, through another derivation, through
 *   a field's `defaultValue` that reads a derivation, or through the constraints that decide whether a field takes part. `cycle`
 *   lists the nodes in order, each a `{ derivation }` id or a `{ field }` path. The issue is at the input that closes it.
 * - `forms/unknown-derivation`: a `$from` names no derivation of the form, in an input or in a bound prop of an element, and any
 *   `defaultValue` reference on an engine with no derivation registered. `id` is the name it gave.
 * - `forms/derivation-inputs`: `inputs` misses a name the derivation's `input` declares (`reason: 'missing'`, issue at
 *   `inputs`) or names one it does not (`'extra'`, issue at that name). `declared` lists the names it declares. Skipped when
 *   the `input` schema has no JSON Schema.
 * - `forms/unknown-derivation-source`: under `strict`, an input reads a field the form does not declare, as
 *   `forms/unresolved-constraint-source` does for a constraint; without `strict` it is a warning.
 * - `forms/derivation-input-kind`: the field an input reads holds a kind of value (`fieldTypes`, JSON Schema types) that the
 *   derivation's `input` member cannot take (`expected`).
 * - `forms/derivation-path`: the `path` of a reference names no member of the `output` of the derivation it reads from. `derivation`
 *   is the derivation whose input reads it, and `key` is the bound key of an element when a bound prop reads it instead.
 * - `forms/bound-without-key`: an element binds a key to a derivation (`key`) and has no `id` (a `name` does not stand in for
 *   it, and an empty `id` is none), so a renderer could not find it again to render it with the result. `type` is the element's `$type`.
 * - `forms/unbindable-key`: an element of `type` binds `key`, which its registration lists as `bindable` but its schema
 *   cannot take: the schema has no such key (`reason: 'missing'`) or requires it (`'required'`). `defaultValue` is bound
 *   without being listed, by a field alone: a static element (`'static'`), a group or a list (`'container'`) and a field inside
 *   the rows of a list (`'row'`) cannot take a default from a derivation.
 * - `forms/malformed-reference`: a `defaultValue` of an element of `type` has a key that starts with `$` and is no
 *   `{ $from, path? }`, so it is neither a reference nor a default.
 * - `forms/unread-derivation`: under `strict`, a derivation that no other derivation and no bound element reads; `getDerived`, an
 *   action and the debugger read a result too, so without `strict` it is a warning logged once. `derivation` is its id.
 * - `forms/derivation-row`: an input reads a field inside an array row, which has no single value to read.
 * - `forms/derivation-empty-source`: an input is written as `$.` or as nothing, which names no field: an empty path would read
 *   the whole form, hidden fields included.
 * - `forms/schema-failed`: a schema failed without saying why.
 *
 * A refinement of forms' own schema is a Zod `custom` issue that carries its code as `params.code`; the issue
 * `validateForm` returns has the code as `code` and the rest of `params` as `params`.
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
	'forms/constraints-without-key': { type: string };
	'forms/contradictory-bounds': { type: string; lowerKey: string; lower: number; upperKey: string; upper: number };
	'forms/no-child-path': { type: string };
	'forms/unknown-element-key': { type: string; key: string };
	'forms/unknown-root-key': { key: string };
	'forms/unknown-step-key': { key: string };
	'forms/rule-not-built': { type: string; reason: string };
	'forms/no-steps': Record<string, never>;
	'forms/foreign-normalized': { formId: string };
	'forms/grid-width-and-column': { keys: string[] };
	'forms/grid-width-overflow': { slot: string; tracks: number; max: number };
	'forms/grid-area-in-container': Record<string, never>;
	'forms/grid-area-and-placement': { keys: string[] };
	'forms/subgrid-array': Record<string, never>;
	'forms/subgrid-no-elements': Record<string, never>;
	'forms/grid-areas-and-tracks': { keys: string[] };
	'forms/grid-areas-no-default': Record<string, never>;
	'forms/grid-widths-and-tracks': { keys: string[] };
	'forms/subgrid-in-areas': Record<string, never>;
	'forms/grid-area-without-areas': Record<string, never>;
	'forms/style-key': { key: string };
	'forms/style-value': { key: string; value: string };
	'forms/html-attributes': { keys: string[] };
	'forms/mask-pattern': MaskPatternProblemParams & { mask: string };
	'forms/mask-definition': { key: string; reason: MaskDefinitionReason };
	'forms/extra-payload-key': { key: string };
	'forms/invalid-pattern': { pattern: string };
	'forms/invalid-time-zone': { timeZone: string };
	'forms/empty-option-value': Record<string, never>;
	'forms/duplicate-option-value': { value: string | number };
	'forms/derivation-cycle': { cycle: DerivationCycleNode[] };
	'forms/unknown-derivation': { id: string };
	'forms/derivation-inputs': { derivation: string; name: string; reason: 'missing' | 'extra'; declared: string[] };
	'forms/unknown-derivation-source': { derivation: string; input: string; field: string };
	'forms/derivation-input-kind': {
		derivation: string;
		input: string;
		field: string;
		fieldTypes: string[];
		expected: string[];
	};
	'forms/derivation-path':
		{ derivation: string; from: string; path: string } | { key: string; from: string; path: string };
	'forms/unread-derivation': { derivation: string };
	'forms/bound-without-key': { type: string; key: string };
	'forms/unbindable-key': {
		type: string;
		key: string;
		reason: 'missing' | 'required' | 'static' | 'container' | 'row';
	};
	'forms/malformed-reference': { type: string; key: string };
	'forms/derivation-row': { derivation: string; input: string; field: string };
	'forms/derivation-empty-source': { derivation: string; input: string; field: string };
	'forms/schema-failed': Record<string, never>;
}

/** One step of a `forms/derivation-cycle`: a derivation by its id, or a field by its path. */
export type DerivationCycleNode = { derivation: string } | { field: string };

/** Why a masked input's `mask` is not a fixed-width pattern: see `forms/mask-pattern`. */
export type MaskPatternProblemParams =
	{ reason: 'line-break' | 'trailing-escape' | 'no-slot' } | { reason: 'reserved-character'; character: string };

/** Why a masked input's `definitions` entry is invalid: see `forms/mask-definition`. */
export type MaskDefinitionReason = 'not-one-character' | 'astral' | 'reserved' | 'not-regex';

/** Whether `code` names an issue forms or `@schema-engine/layout` finds itself, rather than a schema library's. */
export function isEngineIssueCode(code: unknown): code is FormConfigIssueCode | LayoutIssueCode {
	return typeof code === 'string' && (code.startsWith('forms/') || code.startsWith('layout/'));
}

/**
 * The Zod `params` of a refinement of forms' own schema: its code, and the offending data.
 *
 * @remarks Zod has one code for a refinement, `custom`, and keeps what `params` holds, so the code travels there and
 * `fromSchemaIssues` lifts it to the issue's `code`.
 */
export function refinementParams<Code extends FormConfigIssueCode>(
	code: Code,
	params: FormConfigIssueParams[Code],
): Record<string, unknown> {
	return { ...params, code };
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
