import * as z from 'zod/mini';
import { isAbortError } from '@schema-engine/actions';
import { inStorageOrder } from './storage-order.js';
import type { BuilderActionRuntimeContext, BuilderActionRegistration, BuilderActionConfig } from '../../types/index.js';

/**
 * Storage Interface for Auto-Save Plugin
 */
export interface AutoSaveStorage {
	/**
	 * Save form data to storage.
	 *
	 * @remarks
	 * `options.signal` aborts when a newer save of the same entry supersedes this one, or when the form is reset, so a
	 * remote save can stop early. A storage that ignores it is still safe: the next save, and the removal of the draft by a
	 * reset, start only after this one settled.
	 * A save that stops because of the signal may reject with an `AbortError`, as `fetch` does: the action rethrows it, so
	 * the dispatcher reports the run as cancelled, and it reaches neither `onError` nor the failed results.
	 */
	save: (key: string, data: unknown, options?: { signal: AbortSignal }) => Promise<void> | void;
	/** Load form data from storage, synchronously or as a promise. */
	load: (key: string) => unknown;
	/** Remove form data from storage */
	remove: (key: string) => Promise<void> | void;
}

/**
 * Auto-Save Plugin Configuration
 */
export interface AutoSavePluginConfig {
	/** Custom storage implementation */
	storage: AutoSaveStorage;
	/**
	 * Checks whether saving is currently allowed, for example by a consent tool.
	 *
	 * @remarks
	 * It is asked inside the order of the draft's key, after every earlier operation on that key settled. A boolean
	 * answer and the write run in one synchronous step, so a consent revoked meanwhile is never written past. A promise
	 * leaves a gap before the write; for the `localStorage` adapters of `@schema-engine/forms/browser`,
	 * `GDPRConsent.revokeConsent` closes it by removing the draft again once that write settled.
	 */
	shouldSave?: () => boolean | Promise<boolean>;
	/** Called when auto-save succeeds */
	onSave?: (data: unknown, context: BuilderActionRuntimeContext<AutoSaveAction>) => void | Promise<void>;
	/** Called when auto-save fails */
	onError?: (error: string, context: BuilderActionRuntimeContext<AutoSaveAction>) => void | Promise<void>;
	/**
	 * Builds the key of a form's one draft, instead of `autosave_<formId>`.
	 *
	 * @remarks
	 * A `reset` removes the draft at its own `getStorageKey`, so pass the same function to `formResetPlugin`. The two
	 * disagree otherwise and a reset leaves the draft in storage. It is called as a plain function, with no receiver,
	 * and an empty result falls back to the default key.
	 */
	getStorageKey?: (this: void, formId: string) => string;
}

/** Schema for the `auto_save` action configuration. */
export const AutoSaveActionSchema = z.object({
	/** Optional description for documentation and debugging purposes */
	description: z.optional(z.string()),
	/** Whether to include sensitive fields in auto-save */
	includeSensitive: z.optional(z._default(z.boolean(), false)),
});

export type AutoSaveAction = BuilderActionConfig<'auto_save', typeof AutoSaveActionSchema>;

/** What one save run ends with: the result to return as it is, or the data it saved. */
type SaveOutcome =
	| { result: { success: boolean; message?: string; error?: string; shouldContinue: boolean } }
	| { saved: Record<string, unknown> };

const autoSaveDraftKeyPrefix = 'autosave_';

/**
 * Builds the default key of a form's draft, `autosave_<formId>`, which `auto_save` writes and `reset` removes.
 *
 * @remarks
 * For code that reads the draft itself, such as an action that restores it on `form_mount`. A registration that passes
 * `getStorageKey` uses that function's key instead.
 */
export function getAutoSaveDraftStorageKey(formId: string): string {
	return `${autoSaveDraftKeyPrefix}${formId}`;
}

/**
 * Reads the draft at `key` from `storage` once every save and removal of that key started earlier has settled.
 *
 * @remarks
 * For code that restores a draft itself, such as an action on `form_mount`: a read that starts while a save or a reset
 * of the key is still writing sees what it wrote, and a later save of the key waits for the read. Pass the storage
 * object `autoSavePlugin` was given, since the order is kept per storage object, and the key it writes:
 * `getAutoSaveDraftStorageKey(formId)`, or the result of the `getStorageKey` it was given. A synchronous `load` runs at
 * once when nothing is pending; the result always comes as a promise.
 */
export function loadDraft(storage: AutoSaveStorage, key: string): Promise<unknown> {
	return inStorageOrder(storage, key, () => storage.load(key));
}

/**
 * Resolves the key of a form's draft for both `auto_save` and `reset`.
 *
 * @remarks
 * Both plugins resolve through this one function, so they call `getStorageKey` the same way, as a plain function, and
 * an empty result falls back to the default key in both.
 */
export function resolveAutoSaveDraftStorageKey(
	formId: string,
	getStorageKey?: (this: void, formId: string) => string,
): string {
	return getStorageKey?.(formId) || getAutoSaveDraftStorageKey(formId);
}

/** Creates a configured `auto_save` action registration. */
export function autoSavePlugin(
	config: AutoSavePluginConfig,
): BuilderActionRegistration<'auto_save', typeof AutoSaveActionSchema> {
	const { storage, getStorageKey } = config;

	const handler = async (context: BuilderActionRuntimeContext<AutoSaveAction>) => {
		const action = context.config;
		try {
			const storageKey = resolveAutoSaveDraftStorageKey(context.formId, getStorageKey);

			const outcome = await inStorageOrder<SaveOutcome>(storage, storageKey, async () => {
				const allowed = config.shouldSave?.() ?? true;
				if (!(typeof allowed === 'boolean' ? allowed : await allowed)) {
					return {
						result: {
							success: true,
							message: 'Auto-save skipped because permission was not granted',
							shouldContinue: true,
						},
					};
				}
				if (context.signal.aborted) throw new DOMException('Auto-save cancelled', 'AbortError');

				const formData = context.formData;

				if (!formData || Object.keys(formData).length === 0) {
					return {
						result: {
							success: false,
							error: 'No form data available for auto-save',
							shouldContinue: true,
						},
					};
				}

				const saved = action.includeSensitive
					? formData
					: Object.fromEntries(
							Object.entries(formData).filter(
								([key]) =>
									!key.toLowerCase().includes('password') &&
									!key.toLowerCase().includes('secret') &&
									!key.toLowerCase().includes('token'),
							),
						);

				await storage.save(storageKey, saved, { signal: context.signal });
				return { saved };
			});
			if ('result' in outcome) return outcome.result;
			const dataToSave = outcome.saved;

			if (config.onSave) {
				await config.onSave(dataToSave, context);
			}

			return {
				success: true,
				message: `Form data auto-saved to ${storageKey}`,
				shouldContinue: true,
			};
		} catch (error) {
			if (context.signal.aborted && isAbortError(error)) throw error;
			const errorMessage = error instanceof Error ? error.message : 'Failed to auto-save';

			if (config.onError) {
				await config.onError(errorMessage, context);
			}

			return {
				success: false,
				error: errorMessage,
				shouldContinue: true,
			};
		}
	};

	return {
		$type: 'auto_save',
		schema: AutoSaveActionSchema,
		metadata: {
			name: 'Auto Save',
			description: 'Automatically save form data to storage',
			icon: 'save',
			defaultTriggers: [{ trigger: 'form_change', debounce: 800 }],
		},
		execute: handler,
	};
}
