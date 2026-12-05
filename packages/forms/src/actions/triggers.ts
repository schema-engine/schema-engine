import * as z from 'zod/mini';

/**
 * Action Triggers
 *
 * Events that can trigger action execution.
 * Actions can respond to one or more triggers, and some triggers form lifecycle chains.
 *
 * Lifecycle Chains:
 * - Submit: form_submit_start → form_submit → form_submit_success/form_submit_error → form_submit_complete
 * - Step: step_leave → step_change → step_enter
 *
 * @remarks
 * The step triggers fire only when the current step changes: by `next`, `back` or `goTo`, by the move to the
 * first step with an error after a failed or server-rejected submission, and by the move off a step that
 * became skipped. A reset fires none. Step actions cannot block a move; their failures are reported through
 * `onActionResults`. `step_leave` runs while the step being left is current and `step_change` and
 * `step_enter` once the new step is.
 *
 * A reset is its own trigger, `form_reset`, and is never reported as `form_change`: `form_change` means the values
 * changed by a command other than a reset (a value written by the user, a row command, code). The `form_change`
 * context lists the dotted paths the update changed in `changed`, merged across a `debounce` window and across the runs a newer run replaced before they finished.
 *
 * @form_mount - When the form's runtime mounts, once per runtime; an unmount that aborted it before it settled lets the next mount run again the actions that never started or threw an `AbortError`, and none that returned
 * @form_unmount - When the form's runtime unmounts, once per unmount (React's StrictMode and a DOM move of a Radiant form in production unmount too, so it does not prove the form is gone): fire and forget, so its actions are not aborted by the unmount and their results are not reported
 * @form_change - When the form's values change, a reset aside
 * @field_focus - When the user moves into a field: once per visit, however many controls the field has, and also when the form moves focus itself (the context's `field.source` says which)
 * @field_commit - When the user leaves a field whose value differs from the one it had on arrival: a visit that ends where it began fires nothing. `field.valid` says whether the committed value passed the field's rules
 * @form_reset - When the form was reset, whoever reset it
 * @form_submit - When the submit actions run, after validation passed
 * @step_change - When the current step has changed
 * @step_enter - When a step has become the current step
 * @step_leave - When the current step is about to change
 * @form_submit_invalid - When a submit is refused before it starts: validation found errors, could not run, or the values do not match what the form declares. The context lists the failing paths in `invalid`
 * @step_invalid - When validation refuses a move forward off a step (Next, a jump or submit on a step that is not the last). The context lists the failing paths in `invalid`
 * @form_submit_start - When submit process begins (after validation, before the submit actions)
 * @form_submit_success - When submit completes successfully (internal lifecycle)
 * @form_submit_error - When submit fails (internal lifecycle)
 * @form_submit_complete - When submit process finishes, regardless of outcome (internal lifecycle)
 */
export const FormActionTriggerSchema = z.enum([
	'form_mount',
	'form_unmount',
	'form_change',
	'field_focus',
	'field_commit',
	'form_reset',
	'form_submit',
	'form_submit_invalid',
	'form_submit_start',
	'form_submit_success',
	'form_submit_error',
	'form_submit_complete',
	'step_change',
	'step_enter',
	'step_leave',
	'step_invalid',
]);

export type FormActionTrigger = z.infer<typeof FormActionTriggerSchema>;

const Delay = z.number().check(z.gte(0), z.lte(2_147_483_647));

/**
 * The `debounce` option as a form takes it: a delay in milliseconds, or `{ wait, maxWait }`.
 *
 * @remarks
 * `@schema-engine/actions` owns what a debounce means (`debounceSchema` there checks the same values, and a test holds
 * the two together). This copy is Zod so the same value validates a form and writes its JSON Schema export, which a
 * Standard Schema of another library cannot do inside a Zod object.
 */
export const FormDebounceSchema = z
	.union([
		Delay,
		z
			.strictObject({ wait: Delay, maxWait: z.optional(Delay) })
			.check(
				z.refine(
					(debounce) => debounce.maxWait === undefined || debounce.maxWait >= debounce.wait,
					'maxWait must not be below wait.',
				),
			),
	])
	.check(
		z.describe(
			'Milliseconds to wait for quiet before the action runs, or { wait, maxWait } to also run at least every maxWait.',
		),
	);

const FieldPattern = z
	.string()
	.check(
		z.regex(/^[^.]+(\.[^.]+)*$/, 'A field is a dotted path with no empty segment.'),
		z.describe(
			'A dotted field path, keyed like errors and touched, with * for a row index: contacts.*.email. It matches the field, what is below it, and the paths above it that hold it.',
		),
	);

/**
 * The `fields` option: the dotted paths a field trigger or `form_change` answers.
 *
 * @remarks A path matches when it and the pattern agree over the shorter of the two: the field it names, the fields below it, and the paths above it that hold the field (`contacts` and `contacts.1` for `contacts.*.email`). `*` stands for one segment, a row index.
 */
const FormFieldsSchema = z
	.array(FieldPattern)
	.check(
		z.minLength(1),
		z.describe('The fields this trigger answers; an event on any other field leaves the entry alone.'),
	);

/**
 * The `validity` option of `field_commit`: `'any'` runs for every commit, `'valid'` only for a commit whose value passed the
 * field's rules and `'invalid'` only for one that failed them, after a rule still pending at the commit has settled.
 */
const FormValiditySchema = z
	.enum(['any', 'valid', 'invalid'])
	.check(
		z.describe(
			"'valid' runs only when the committed value passes the field's rules and 'invalid' only when it fails them, after a rule still pending has settled. Defaults to 'any'.",
		),
	);

/**
 * Each form trigger with the schema of its options, or `null` for a trigger that takes none.
 *
 * @remarks
 * The one definition of what a trigger item may carry in a form: `parseOwnerActions` hands it to `parseActions`, which
 * checks each item against its trigger's schema, and the JSON Schema export writes the items of `triggers` from the same
 * value. A trigger takes an option by listing it here: `debounce` on `form_change` and the two field triggers, `fields`
 * on those three, and `validity` on `field_commit` alone.
 */
export const FormActionTriggerOptions: Readonly<Record<FormActionTrigger, z.ZodMiniObject | null>> = {
	form_mount: null,
	form_unmount: null,
	form_change: z.object({ debounce: z.optional(FormDebounceSchema), fields: z.optional(FormFieldsSchema) }),
	field_focus: z.object({ debounce: z.optional(FormDebounceSchema), fields: z.optional(FormFieldsSchema) }),
	field_commit: z.object({
		debounce: z.optional(FormDebounceSchema),
		fields: z.optional(FormFieldsSchema),
		validity: z.optional(FormValiditySchema),
	}),
	form_reset: null,
	form_submit: null,
	form_submit_invalid: null,
	form_submit_start: null,
	form_submit_success: null,
	form_submit_error: null,
	form_submit_complete: null,
	step_change: null,
	step_enter: null,
	step_leave: null,
	step_invalid: null,
};
