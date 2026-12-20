import type { FormFetch } from '../lib/form-fetch.js';
import type { BuilderActionBaseContext } from '../types/index.js';
import type { FormStateError } from '../state-container/types.js';

/**
 * Renderer form state in the engine's shape.
 *
 * @remarks
 * `errors` is flat, one entry per dotted field path, so `address.street` is read as
 * `errors['address.street']` in every renderer and a container and a row inside it
 * can both fail, and `touched` and `dirty` are flat the same way. A renderer that keeps them in another shape
 * converts them before building the context.
 *
 * `isValid` is the snapshot's: true when no error is recorded, in every renderer. It says
 * nothing about fields no validation has reached; `context.form.checkValidity()` answers for
 * the current values.
 */
export interface FormActionContextFormState {
	/** Whether no error is recorded for a path that takes part, as `snapshot.isValid` says. */
	isValid: boolean;
	/** Errors by dotted field path, as `validateFormValues` returns them. */
	errors: Readonly<Record<string, FormStateError>>;
	/** Touched fields by dotted path, `true` at each field the user has touched. */
	touched: Readonly<Partial<Record<string, boolean>>>;
	/**
	 * Dirty fields by dotted path, `true` at each field whose value differs from the default, as `snapshot.dirty` says.
	 *
	 * @remarks `dirty` is optional: absent means no field is dirty. Like `errors`, it is a plain record keyed by dotted path, so read a path by its own key: `dirty?.[path] === true`, since `dirty?.toString` is a method of `Object.prototype` when no field of that name is dirty.
	 */
	dirty?: Readonly<Record<string, true>>;
	submitCount: number;
}

interface BuildFormActionContextOptions<TForm extends BuilderActionBaseContext['form']> {
	/** What the trigger adds to the context, beside what every context has. */
	detail?: Pick<BuilderActionBaseContext, 'changed' | 'invalid' | 'field'>;
	config: { id?: string };
	values: Record<string, unknown>;
	/** Drops the values the config marks as secret, which the context hands to actions as `omitSensitive`. */
	omitSensitive: BuilderActionBaseContext['omitSensitive'];
	formState: FormActionContextFormState;
	/**
	 * The current step: its id, its position among the steps that are not skipped, how many there are and when it became
	 * current (`startedAt`, a `Date.now()` timestamp).
	 */
	step: { id: string; position: number; total: number; startedAt: number };
	mountedAt: number;
	form: TForm;
	/** The engine's `fetch`, which the context hands to actions. */
	fetch: FormFetch;
}

const countTouched = (touched: Readonly<Partial<Record<string, boolean>>>): number =>
	Object.values(touched).filter((isTouched) => isTouched === true).length;

/**
 * Builds the framework-neutral action context used by form action dispatch.
 *
 * @remarks
 * `userInteractions` counts touched fields plus submissions.
 */
export function buildFormActionContext<TForm extends BuilderActionBaseContext['form']>({
	config,
	values,
	omitSensitive,
	formState,
	step,
	mountedAt,
	form,
	fetch,
	detail,
}: BuildFormActionContextOptions<TForm>): BuilderActionBaseContext {
	const now = Date.now();

	return {
		formId: config.id || 'unnamed-form',
		formData: values,
		omitSensitive,
		stepId: step.id,
		currentStep: step.position,
		totalSteps: step.total,
		isValid: formState.isValid,
		errors: formState.errors,
		dirty: formState.dirty,
		metadata: {
			stepStartTime: step.startedAt,
			stepTime: now - step.startedAt,
			totalFormTime: now - mountedAt,
			userInteractions: countTouched(formState.touched) + formState.submitCount,
		},
		form,
		fetch,
		...detail,
	};
}

interface ActionScopes<TAction> {
	actions?: readonly TAction[];
	steps: readonly { id: string; actions?: readonly TAction[] }[];
}

/**
 * Lists the actions a trigger dispatches while the step `stepId` is current: the form's `actions`,
 * then that step's.
 *
 * @remarks
 * The runtime dispatches `step_leave` while the step being left is current and `step_change` and
 * `step_enter` once the entered step is, so a step's actions see the step triggers of navigation
 * into and out of that step, plus every other trigger fired while it is current.
 */
export function collectStepActions<TAction>(config: ActionScopes<TAction>, stepId: string): TAction[] {
	return [...(config.actions ?? []), ...(config.steps.find((step) => step.id === stepId)?.actions ?? [])];
}

/** Whether the form or any of its steps configures an action. */
export function hasConfiguredActions(config: ActionScopes<unknown>): boolean {
	return Boolean(config.actions?.length) || config.steps.some((step) => Boolean(step.actions?.length));
}
