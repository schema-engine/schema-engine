import type {
	EngineOutputMaps,
	DeepReadonly,
	ElementConfig,
	FormActionConfig,
	DefaultValuesOf,
	FormActionTrigger,
	FormSubmissionState,
	FormSubmitHelpers,
	FormValues,
	NormalizedFormConfig,
	SubmissionActionResult,
} from '@schema-engine/forms';
import type { RequiredFlagSource } from '../is-element-required.js';
import type {
	FormIssueFormatter,
	FormStateError,
	FormStateHydration,
	FormStateIssue,
	FormStateResetOptions,
	FormSubmissionIssue,
	FormValidateResult,
} from '@schema-engine/forms/state-container';
import type { ChangeEvent, CSSProperties, FocusEvent, ReactNode, RefCallback } from 'react';

/**
 * What `useFormContext` returns: the commands over the form and a lazily tracked `formState`.
 *
 * @remarks
 * `formState` is read through getters, and a component re-renders only for the keys it reads: a submit
 * button that reads `submission` does not re-render while the user types. `errors` is flat by dotted path
 * (`contacts.0.email`). An error is its text, which the form's formatter makes or else the issue's own
 * `message`, and it is absent when there is neither.
 */
export interface FormContextValue {
	/** The values the form holds now. */
	getValues: () => FormValues;
	/** Writes the branch at `name` as a change. */
	setValue: (name: string, value: unknown) => void;
	/** Validates `name` (a path or several; the whole form when omitted) and says how that ended: `passed`, `invalid` or `overtaken` by an edit or a reset, which is no verdict. */
	validate: (name?: string | readonly string[]) => Promise<FormValidateResult>;
	/**
	 * Restores the defaults, or replaces them with `values` first, and clears the errors, marks and the submission state: a fresh form.
	 *
	 * @remarks `options.owned` lists the fields with a bound default that a stored record keeps as the user's: see `FormStateContainer.reset`.
	 */
	reset: (values?: Record<string, unknown>, options?: FormStateResetOptions) => void;
	/** Focuses the control a field registered with the `ref` of `useFormField`, or calls the field's `focus` option. */
	setFocus: (name: string) => void;
	/**
	 * The text of an issue, an issue of a field or why a submission failed, as the form's formatter says.
	 *
	 * @remarks It answers with the issue's own `message` when there is no formatter or it says nothing, and with `undefined` when there is neither. A submission failure takes `FORM_ROOT` as its path.
	 */
	formatIssue: (issue: FormStateIssue | FormSubmissionIssue, field: { readonly path: string }) => string | undefined;
	/** Hides the outcome of the last submission: the status goes back to `idle` and its failures are dropped. */
	clearSubmission: () => void;
	formState: {
		errors: Record<string, { message?: string }>;
		/** Whether no error from any source is recorded. Cheap, and no proof that the values are valid. */
		isValid: boolean;
		/** The one submission state: the status (`validating` while it is checked, `submitting` once it passed and its actions and `onSubmit` run), the failures as issues worded by `formatIssue`, and the submissions that ended, whether they passed or failed validation. */
		submission: FormSubmissionState;
	};
}

/**
 * The state of the field at a path, as `useFormField` reads it.
 *
 * @remarks
 * `error` and `warning` are texts, from the form's formatter or else the issue's own `message`. A field can be
 * `invalid` with no `error` to show, when nothing says what is wrong in words, so a widget marks itself invalid
 * from `invalid` and not from the text. `issue` is the engine's error, with its `type`, `ruleId`, `params` and
 * every issue in `all`, for a widget that words it itself. It holds no value: `useWatch` reads values.
 */
export interface FormFieldStatus {
	error?: string;
	warning?: string;
	issue: FormStateError | undefined;
	/** Whether the field has a blocking error, whatever its text. */
	invalid: boolean;
	/** Whether the field, a field around it or a field below it has been blurred. */
	isTouched: boolean;
	/** Whether the field or a field below it differs from the defaults. */
	isDirty: boolean;
	/** Whether a check that asked for exactly this field is still running. */
	isValidating: boolean;
}

/**
 * The parts of an element config that `useFormField` reads.
 *
 * @remarks A registration passes its own config as it is: the hook asks for no more than this, so the config of any element type fits.
 */
export type FormFieldConfig = Pick<
	ElementConfig,
	'name' | 'id' | 'disabled' | 'readOnly' | 'htmlAttributes' | 'grid' | 'style' | 'constraints'
> &
	RequiredFlagSource & { description?: string };

/** The props a field puts on its control, over the config's `htmlAttributes`. */
export interface FormControlProps {
	/**
	 * The config's `id`, or one React generates (`useId`) for a field without it: the base of the ids of the field's label, description and error.
	 *
	 * @remarks A widget builds the ids of its other parts from this one, such as the label of a group or the options of a list. The `config.id` a rendered field receives is the same, but its type says a config may leave it out.
	 */
	id: string;
	name: string;
	required: boolean;
	disabled: boolean;
	readOnly: boolean | undefined;
	/** Present when the config is `readOnly`, for a control with no native read-only state, such as a `role="checkbox"` button. */
	'aria-readonly'?: true;
	/**
	 * Registers the control with the form: `setFocus` and a failed submit focus it, and when it is an input, select or textarea the form reports what the browser says about its value.
	 *
	 * @remarks A control that is not native can take it too, for focus alone. With the field's `focus` option it can be any element of the field, such as a group with no focusable root: the option moves focus, and the element only places the field in document order.
	 */
	ref: RefCallback<HTMLElement | null>;
	'aria-invalid': boolean;
	/** The ids of the elements that describe the control: the field's description and its error, as `descriptionProps` and `errorProps` give them. */
	'aria-describedby': string | undefined;
}

/**
 * The focus and blur of a field, reported to the form once per visit.
 *
 * @remarks
 * Spread one pair per field, on the one element that holds the field's controls, such as the field's root or, for
 * a field of one control, the control itself, and never inside the element of another field: React's `onFocus`
 * and `onBlur` bubble, so every control and every popup the field renders under it counts, and a nested field's
 * events would reach both. A move of focus inside that element, or into a popup rendered from it, is
 * neither a blur nor a second focus, so `validationMode: 'onBlur'` validates when the user leaves the field and
 * not while they are choosing in it. Spread on one part of the field only, focus moving into a popup outside that
 * part, or a press of a label whose control is outside it, is a leave; left off, the field reports no visit, so it is
 * never blurred.
 *
 * The pair is the same object on every render while the field's path is the same, so a memoized widget it is passed to is not re-rendered by it.
 */
export interface FieldFocusProps {
	onFocus: (event: FocusEvent<HTMLElement>) => void;
	onBlur: (event: FocusEvent<HTMLElement>) => void;
}

/** What an uncontrolled field puts on its native control: {@link FormControlProps} and the handler that carries the user's changes into the form. */
export interface NativeControlProps extends FormControlProps {
	onChange: (event: ChangeEvent<HTMLElement>) => void;
}

/**
 * What the parts of a field that come from its element config are, in either mode.
 *
 * @remarks `required` is the constraint-evaluated one, so a field that a constraint makes required is.
 */
interface FormFieldElement extends FormFieldStatus {
	required: boolean;
	disabled: boolean;
	/** The field's focus and blur, for the element that holds its controls. */
	focusProps: FieldFocusProps;
	/** Props for the `label` of the control: its `for` is the `id` of `fieldProps`. */
	labelProps: { htmlFor: string };
	/**
	 * Props for the element that shows the config's `description`; `null` when there is none.
	 *
	 * @remarks The control's `aria-describedby` names this id while the config has a description, so the element stays in the document even when it is hidden, for instance while the error replaces it.
	 */
	descriptionProps: { id: string } | null;
	/** Props for the element that shows the error; `null` when there is no text to show. The control's `aria-describedby` names this id. */
	errorProps: { id: string; role: 'alert' } | null;
	containerStyles: CSSProperties;
}

/**
 * What `useFormField` binds a native control to: the field's status and what its config adds.
 *
 * @remarks
 * The control keeps its own value and the field never re-renders for a keystroke. Spread `fieldProps` on
 * the control and give it `defaultValue` (`defaultChecked` for a checkbox, `defaultChecked={value === option}`
 * for a radio). `defaultValue` is frozen when the field mounts, and while the form hydrates it is the
 * server's value, so the markup matches.
 */
export interface FormField extends FormFieldElement {
	/** The value the control starts with, as the container held it when the field mounted. */
	defaultValue: unknown;
	/** Props for the control: its id, name, state attributes and the config's `htmlAttributes`, and the handlers that report its changes. */
	fieldProps: NativeControlProps;
}

/**
 * What `useFormField` binds a component to when it takes only `value` and `onChange` props.
 *
 * @remarks
 * The field re-renders whenever its value changes, since the component shows it. `onChange` writes a value
 * and `focusProps` marks the field blurred when the user leaves it. `fieldProps` has no change handler, and its
 * `ref` still serves focus and, when it lands on a native control, the facts the browser reports.
 */
export interface ControlledFormField<TValue = unknown> extends FormFieldElement {
	value: unknown;
	/**
	 * Writes the value the user chose and then calls the `onChange` option with it.
	 *
	 * @remarks It does neither while the config is `readOnly` or `disabled`.
	 */
	onChange: (value: TValue) => void;
	fieldProps: FormControlProps;
}

/**
 * How a field is bound.
 *
 * @remarks
 * Left out it is uncontrolled, and `controlled: true` is for a component that takes `value` and `onChange`.
 * `onFocus` and `onBlur` are called once per visit to the field, after the form has been told: they are how an
 * application listens to a widget, and take no event.
 */
export interface FormFieldOptions {
	controlled?: boolean;
	onFocus?: () => void;
	onBlur?: () => void;
	/**
	 * Moves focus into the field whenever the form does (`setFocus`, a failed submit or step, a new row), in place of focusing `element`, the element `fieldProps.ref` is on.
	 *
	 * @remarks
	 * For a widget whose root takes no focus, such as a date picker's group of segments or a slider whose thumb is the focusable part: `fieldProps.ref` goes on the root, which places the field in document order, and `focus` hands focus to the part that takes it, found from `element` or held in a ref. It must move focus before it returns, or the form reports that focus as the user's. The field's `ref` is still needed: without it the field is not registered and `focus` is never called.
	 */
	focus?: (element: HTMLElement) => void;
}

/** How a component that takes `value` and `onChange` is bound. */
export interface ControlledFormFieldOptions<TValue = unknown> extends FormFieldOptions {
	controlled: true;
	/**
	 * Called with each value the field's `onChange` writes, after the form has it: how an application listens to the
	 * widget's changes. A write that `readOnly` or `disabled` ignores does not call it, and neither does a list the field
	 * already holds; a single value the field already holds does call it.
	 */
	onChange?: (value: TValue) => void;
}

/**
 * An action of a normalized form config, as the registrations of the engine type it: frozen, like the config.
 */
export type FormProviderAction<TOutputs extends EngineOutputMaps = EngineOutputMaps> = DeepReadonly<
	FormActionConfig<TOutputs['actions']>
>;

/**
 * Props for the FormProvider component
 *
 * @template TValues - The values the form submits: the type its config carries (`engine.defineForm` of a literal, or `engine.validateForm(json, { values })`), else {@link FormValues}. It types `onSubmit`, `onAction` and `defaultValues`, never `onChange`, whose values are live and may be excluded or unfinished.
 */
export interface FormProviderProps<
	TOutputs extends EngineOutputMaps = EngineOutputMaps,
	TValues extends FormValues = FormValues,
> {
	/**
	 * The form, normalized by the engine (`engine.validateForm`).
	 *
	 * @remarks Its `validationMode`, `reValidateMode` and `payload` go to the form's container as they are.
	 */
	config: NormalizedFormConfig<TOutputs['elements'], TOutputs['recipes'], TOutputs['actions'], TValues>;
	/** Optional default values for form fields */
	defaultValues?: DefaultValuesOf<NoInfer<TValues>>;
	/**
	 * The snapshot of a container that rendered the form elsewhere, such as the values a visitor typed before the server rendered the form again: the form starts from its values and row ids.
	 *
	 * @remarks
	 * Pass the same snapshot to the server render and to the client that hydrates it, so both render the same markup, and the same `defaultValues`, which stay what the form started from and what `reset` restores: the fields that differ from them are dirty. `toHydration(container.getServerSnapshot())` is one. Only the first runtime of the form starts from it: a new config or engine starts from the runtime it replaces, keeping what the user changed wherever the new config still has the field.
	 */
	snapshot?: FormStateHydration;
	/** React children to render inside the form context */
	children: ReactNode;
	/**
	 * Callback function executed on successful form submission, with the values that passed validation.
	 *
	 * @remarks `setServerErrors` shows the server's answer to this submission on the fields it names.
	 */
	onSubmit?: (data: TValues, helpers: FormSubmitHelpers) => void | Promise<void>;
	/** Callback function executed whenever form data changes */
	onChange?: (data: FormValues) => void;
	/** Callback function executed when a form action is triggered */
	onAction?: (action: FormProviderAction<TOutputs>, data: TValues) => void | Promise<void>;
	/** Results of each action trigger, including submission failures. */
	onActionResults?: (results: readonly SubmissionActionResult[], trigger: FormActionTrigger) => void | Promise<void>;
	/**
	 * Takes the page to the `redirectUrl` a submit action asked for, once the whole submission succeeded.
	 *
	 * @remarks Defaults to `location.assign` in a browser and does nothing on a server. Pass your router's navigate to keep the visit client-side.
	 */
	navigate?: (url: string) => void;
	/**
	 * Turns an issue into the text a field or a submission failure shows, for this form.
	 *
	 * @remarks Overrides the engine's `formatIssue` (`createFormEngine({ formatIssue })`). It is the only per-form override.
	 */
	formatIssue?: FormIssueFormatter;
}
