import type { DerivedResult } from '../derivations/types.js';
import type { FormFetch } from '../lib/form-fetch.js';
import type { FormActionTrigger } from '../actions/triggers.js';
import type { ActionRuntimeContext } from '@schema-engine/actions';
import type { FormFieldSource, FormStateError, FormValidateResult } from '../state-container/types.js';

/**
 * The field a `field_focus` or `field_commit` action ran for.
 *
 * @remarks `value` and `previous` are plain values, as `form.getValue` returns them, never the container's frozen copies.
 */
export interface FormActionField {
	/** The dotted path of the field, with its row index in it: `contacts.1.email`. */
	path: string;
	/** The value of the field: at focus on `field_focus`, and the value the user left it with on `field_commit`. */
	value: unknown;
	/** The value the field had when the visit began, which on `field_focus` is `value` itself. */
	previous: unknown;
	/**
	 * Whether the committed value passes the field's rules, and the rules of the fields below it, once every rule pending at the commit settled.
	 *
	 * @remarks
	 * `undefined` on `field_focus`, which waits for nothing. It answers for the value of the commit, as `form.checkValidity` does for the form, and records and shows no error.
	 * Getting it runs the field's rules once more for the commit: an asynchronous rule is called again and a debounced rule's delay applies before the action runs, whether or not the action reads it.
	 * A commit whose value the field no longer holds when it is published, or whose rules could not run, is not checked: `valid` is `false`, and no entry with a `validity` of `'valid'` or `'invalid'` answers it.
	 */
	valid: boolean | undefined;
	/** `'program'` when the form moved focus itself (to the first error, `setFocus`, a row that was just added), `'user'` when the user did. */
	source: FormFieldSource;
}

/**
 * Base action context for the builder pattern.
 *
 * Contains the caller-provided form state, validation state, and metadata.
 * The action dispatcher enriches this base context with `config` and `trigger`
 * before invoking action handlers.
 */
export interface BuilderActionBaseContext {
	/** Unique form identifier */
	formId: string;
	/** Current form data (all fields) */
	formData: Record<string, unknown>;
	/**
	 * `values` without what the form's config marks as secret: a password input or an element with `sensitive: true`, at any depth.
	 *
	 * @remarks
	 * Pass it values of the form's own shape, such as `formData`. It decides by the elements, never by the names of the keys, so a nested
	 * password or a password input under another name is left out, and a field named `token` is kept.
	 */
	omitSensitive: (values: Record<string, unknown>) => Record<string, unknown>;
	/** The id of the current step. */
	stepId: string;
	/** The 0-based position of the current step among the steps that are not skipped. */
	currentStep: number;
	/** How many steps are not skipped. */
	totalSteps: number;
	/**
	 * Whether no validation error is currently recorded.
	 *
	 * @remarks
	 * It is true on a pristine form even when a required field is empty, until a validation records an error.
	 * Call `form.checkValidity()` to validate the current values.
	 */
	isValid: boolean;
	/**
	 * Validation errors by dotted field path; `'__root__'` is the form itself. Warnings are not included.
	 *
	 * @remarks
	 * The `errors` and `dirty` maps are plain records keyed by dotted path, as the container's snapshot hands them out, so a path
	 * that is not in the map but is named like a method of `Object.prototype` (`toString`, `valueOf` and `hasOwnProperty` are legal
	 * field names) reads that method. Read a path by its own key: `Object.hasOwn(context.errors, path)` and `context.dirty?.[path] === true`.
	 */
	errors: Readonly<Record<string, FormStateError>>;
	/**
	 * The fields whose value differs from the form's defaults, by dotted path, `true` at each.
	 *
	 * @remarks
	 * The runtime always sets it; a hand-built context may leave it out, and absent means no field is dirty. Read a path as `context.dirty?.[path] === true`,
	 * by its own key, as the remarks of `errors` say.
	 * It says what differs now, not who wrote the value or when: a value an action wrote with `form.setValue` is dirty like one the user typed,
	 * a field put back to its default is no longer dirty, and `form.reset` clears every mark. A `form_change` action therefore cannot tell a user's edit
	 * from an action's by this map alone. An array's own mark means its row count changed, and its rows are compared by index, so appending a row
	 * does not make the existing rows dirty. The map is the one current when the trigger was dispatched, and every action of that trigger shares it, so a write
	 * an action makes shows to the actions of the next trigger and not to the others of its own. On a submission, `form_submit` sees the writes of `form_submit_start`
	 * and `form_submit_success` those of `form_submit`. On `form_submit_start` and `form_submit`, `formData` holds the values being submitted while `dirty` is the live
	 * form state, so a write made by an earlier trigger of the submission is in `dirty` and not in `formData`.
	 */
	dirty?: Readonly<Record<string, true>>;
	/** Form metadata and timing information */
	metadata: {
		/**
		 * When the current step became current, a `Date.now()` timestamp.
		 *
		 * @remarks Set when the runtime moves to the step, a reset back to the first step included; the form's first step starts when the runtime is created.
		 */
		stepStartTime: number;
		/**
		 * Time spent on the current step so far (ms): the time of the dispatch minus `stepStartTime`.
		 *
		 * @remarks Optional so a context built by hand (a test of an action) need not set it; the runtime always sets it, and a reader without it can use `Date.now() - stepStartTime`.
		 */
		stepTime?: number;
		/** Total time spent in form (ms) */
		totalFormTime: number;
		/** Number of user interactions */
		userInteractions: number;
	};
	/**
	 * The dotted paths the update changed, such as `contacts.1.email`, on a `form_change` action.
	 *
	 * @remarks
	 * Present only when the trigger is `form_change`. A debounced `form_change` lists the paths changed since the last run that
	 * finished, once each: the paths of every run that a newer one replaced before it finished, and of the updates of its wait. An array is listed itself when its row count changes, next to the paths of the rows that were added, removed or moved, so
	 * `changed.some((path) => path === 'contacts' || path.startsWith('contacts.'))` asks whether a list of rows changed. An object
	 * is listed itself only when it is added or removed as a whole (`address`, when `address` was absent): a key added to or
	 * removed from an object that exists before and after is listed as its own path (`address.line2`).
	 */
	changed?: readonly string[];
	/**
	 * The dotted paths that failed validation, on a `form_submit_invalid` or `step_invalid` action.
	 *
	 * @remarks Present only for those triggers. It is empty when validation could not run, and `errors` then holds no error for it.
	 */
	invalid?: readonly string[];
	/**
	 * The field the user visited, on a `field_focus` or `field_commit` action.
	 *
	 * @remarks Present only for those triggers. A handler narrows on `trigger`, and the entry answers the whole form: it is never attached to an element.
	 * The entries that answer are those of the step current when the visit began, while `stepId` stays the step current at the dispatch: a field that Next unmounts commits to its own step's entries with the next step's `stepId`.
	 */
	field?: FormActionField;
	/**
	 * The engine's request function, with its CSRF policy applied.
	 *
	 * @remarks Use it for every request an action makes: a same-origin unsafe request then carries the token, and nothing else does.
	 */
	fetch: FormFetch;
	/** Form controller methods (framework-agnostic) */
	form: {
		/** Reset form to initial values */
		reset: () => void;
		/** Set field value */
		setValue: (name: string, value: unknown) => void;
		getValue: (name: string) => unknown;
		/**
		 * The result of the derivation `id` for the values the form holds now, or `undefined` when the form lists none by that id.
		 *
		 * @remarks
		 * Read-only: the same answer the runtime's `getDerived` gives. Check `status` before using `value`: a derivation whose inputs are empty is `idle`.
		 */
		getDerived: (id: string) => DerivedResult | undefined;
		/**
		 * Asks again for the derivation `id` when its result is an `error`: the runtime's `retryDerived`.
		 *
		 * @remarks Optional so a context built by hand (a test of an action) need not set it; the runtime always sets it.
		 */
		retryDerived?: (id: string) => void;
		/**
		 * Validates the whole form, recording and showing its errors, and says how that ended.
		 *
		 * @remarks `'overtaken'` is no verdict: an edit or a reset outran the check, so ask again and do not treat it as invalid.
		 */
		validate: () => Promise<FormValidateResult>;
		/**
		 * Resolves to whether the values current at the call are valid, recording and showing no errors.
		 *
		 * @remarks
		 * Covers every field of every step, unlike a step-scoped `validate`. Fields hidden or disabled, by their config or a constraint, and the fields of a skipped step take no part and are not checked (`resolveParticipation`). Does not cancel a field validation
		 * that is pending, and a later edit does not change the answer. A debounced async rule waits out its delay.
		 */
		checkValidity: () => Promise<boolean>;
	};
}

/**
 * Runtime action context for the builder pattern.
 * Includes the base form context plus the current action config and trigger.
 */
export type BuilderActionRuntimeContext<TConfig = unknown> = ActionRuntimeContext<
	TConfig,
	BuilderActionBaseContext,
	FormActionTrigger
>;
