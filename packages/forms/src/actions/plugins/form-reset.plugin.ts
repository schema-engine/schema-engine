import * as z from 'zod/mini';
import type { BuilderActionRuntimeContext, BuilderActionRegistration, BuilderActionConfig } from '../../types/index.js';
import { inStorageOrder } from './storage-order.js';
import { resolveAutoSaveDraftStorageKey, type AutoSaveStorage } from './auto-save.plugin.js';

/**
 * Reset Plugin Configuration
 */
export interface FormResetPluginConfig {
	/** Storage used to remove a form's auto-saved draft. */
	storage: AutoSaveStorage;
	/**
	 * Asks the user to confirm a reset, with the entry's `confirmMessage`.
	 *
	 * @remarks
	 * Without it nothing can ask, so the registration's schema refuses `confirmMessage` instead of cancelling the reset
	 * for a user who was never asked.
	 */
	confirm?: (message: string) => boolean | Promise<boolean>;
	/**
	 * Builds the key of the form's draft, instead of `autosave_<formId>`.
	 *
	 * @remarks
	 * It must be the `getStorageKey` of the `autoSavePlugin` that writes the draft, or the reset removes a key nothing
	 * wrote. It is called as a plain function, with no receiver, and an empty result falls back to the default key, as in `autoSavePlugin`. `createBrowserActionRegistrations` passes one function to both. `clearDraft` replaces the removal as a whole.
	 */
	getStorageKey?: (this: void, formId: string) => string;
	clearDraft?: (formId: string) => void | Promise<void>;
	resetForm?: (context: BuilderActionRuntimeContext<FormResetAction>) => void;
	onReset?: (context: BuilderActionRuntimeContext<FormResetAction>) => void;
}

/**
 * Schema for the `reset` action configuration of a registration that has a `confirm`.
 *
 * @remarks The container has one reset, back to the defaults, so there is no option to reset to anything else.
 */
export const FormResetActionSchema = z.object({
	description: z.optional(z.string()),
	confirmMessage: z.optional(z.string()),
});

/**
 * Schema for the `reset` action configuration of a registration without a `confirm`, which refuses `confirmMessage`.
 *
 * @remarks
 * A `confirmMessage` nothing can show is a configuration error reported at `confirmMessage` when the form is
 * parsed, and the JSON Schema export lists the key as forbidden.
 */
export const FormResetWithoutConfirmActionSchema = z.object({
	description: z.optional(z.string()),
	confirmMessage: z.optional(
		z.never({ error: 'confirmMessage needs a confirm function: pass one to formResetPlugin' }),
	),
});

export type FormResetAction = BuilderActionConfig<'reset', typeof FormResetActionSchema>;

/**
 * Default form reset implementation using the form container methods
 */
function defaultResetForm(context: BuilderActionRuntimeContext<FormResetAction>) {
	context.form.reset();
}

/**
 * Creates a configured `reset` action registration.
 *
 * @remarks
 * Given a `confirm`, an entry may carry a `confirmMessage`, and the reset runs once `confirm` returns true. Without
 * one the registration's schema refuses `confirmMessage`: nothing can show it, and cancelling the reset for a user who
 * was never asked would be a failure that nobody caused. A config whose `confirm` is only known at run time
 * (`confirm: options.confirm`, a function or `undefined`) has a registration of either schema.
 */
export function formResetPlugin(
	config: FormResetPluginConfig & { confirm: NonNullable<FormResetPluginConfig['confirm']> },
): BuilderActionRegistration<'reset', typeof FormResetActionSchema>;
export function formResetPlugin(
	config: Omit<FormResetPluginConfig, 'confirm'> & { confirm?: undefined },
): BuilderActionRegistration<'reset', typeof FormResetWithoutConfirmActionSchema>;
export function formResetPlugin(
	config: FormResetPluginConfig,
):
	| BuilderActionRegistration<'reset', typeof FormResetActionSchema>
	| BuilderActionRegistration<'reset', typeof FormResetWithoutConfirmActionSchema>;
export function formResetPlugin(
	config: FormResetPluginConfig,
):
	| BuilderActionRegistration<'reset', typeof FormResetActionSchema>
	| BuilderActionRegistration<'reset', typeof FormResetWithoutConfirmActionSchema> {
	const {
		storage,
		confirm,
		getStorageKey,
		clearDraft = (formId: string) => {
			const key = resolveAutoSaveDraftStorageKey(formId, getStorageKey);
			return inStorageOrder(storage, key, () => storage.remove(key));
		},
		resetForm = defaultResetForm,
		onReset = () => {},
	} = config;

	const registration = {
		$type: 'reset' as const,
		metadata: {
			name: 'Reset Form',
			description: 'Remove the saved draft and reset the form to its defaults',
			icon: 'refresh',
			defaultTriggers: ['form_submit_success' as const],
		},
		execute: async (context: BuilderActionRuntimeContext<FormResetAction>) => {
			const action = context.config;
			try {
				if (action.confirmMessage) {
					if (!confirm) throw new Error('A confirmMessage needs the confirm function of formResetPlugin');
					if (!(await confirm(action.confirmMessage))) {
						return {
							success: false,
							error: 'Reset cancelled by user',
							shouldContinue: true,
						};
					}
				}

				await clearDraft(context.formId);
				resetForm(context);
				onReset(context);

				return {
					success: true,
					message: 'Form reset successfully',
					shouldContinue: true,
				};
			} catch (error) {
				return {
					success: false,
					error: error instanceof Error ? error.message : 'Reset failed',
					shouldContinue: true,
				};
			}
		},
	};

	return confirm
		? { ...registration, schema: FormResetActionSchema }
		: { ...registration, schema: FormResetWithoutConfirmActionSchema };
}
