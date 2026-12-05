import * as z from 'zod/mini';
import { defineAction, type ActionConfigBase } from '@schema-engine/actions';
import {
	autoSavePlugin,
	formResetPlugin,
	getAutoSaveDraftStorageKey,
	loadDraft,
	type AutoSaveStorage,
	type BuilderActionBaseContext,
	type FormActionTrigger,
	type FormFetch,
} from '@schema-engine/forms';

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

/** Where a form's draft lives: one document per key, on the server behind `fetch`. */
export function createDraftStorage(fetch: FormFetch): AutoSaveStorage {
	return {
		save: async (key, data, options) => {
			const response = await fetch(`/api/drafts/${key}`, {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(data),
				signal: options?.signal,
			});
			if (!response.ok) throw new Error(`The draft was not saved (${response.status}).`);
		},
		load: async (key) => {
			const response = await fetch(`/api/drafts/${key}`);
			return response.ok ? response.json() : null;
		},
		remove: async (key) => {
			await fetch(`/api/drafts/${key}`, { method: 'DELETE' });
		},
	};
}

/**
 * The `restore_draft` action: puts the values of the saved draft back into the form.
 *
 * @remarks
 * A field the visitor has already filled keeps what they typed while the draft was on its way. `auto_save` waits for
 * this action, as every `form_change` action waits for `form_mount`, so it cannot write over the draft before it is
 * read; then one `form_change` carries the restored and the typed values, and `auto_save` saves them 800 ms later.
 * `loadDraft` reads in order with the saves of the same storage, so a save still writing finishes first. When the form
 * unmounts before the draft arrived, as a DOM move does, it throws the `AbortError` of its signal, so the runtime
 * reports it cancelled and runs it again on the next mount.
 */
const restoreDraftAction = (storage: AutoSaveStorage) =>
	defineFormAction<ActionConfigBase<'restore_draft'>>({
		$type: 'restore_draft',
		schema: z.object({}),
		metadata: { name: 'Restore the draft', defaultTriggers: ['form_mount'] },
		execute: async ({ formId, form, signal }) => {
			const draft = await loadDraft(storage, getAutoSaveDraftStorageKey(formId));
			signal.throwIfAborted();
			if (typeof draft !== 'object' || draft === null) return { success: true };
			for (const [name, value] of Object.entries(draft)) {
				const typed = form.getValue(name);
				if (typed === undefined || typed === '') form.setValue(name, value);
			}
			return { success: true };
		},
	});

/**
 * The actions the draft form names, each registered by hand. The registrations ask the server through `fetch`, the
 * engine's, so what they send goes where the rest of the form's requests go.
 *
 * @remarks
 * `auto_save` keeps one draft for the form, under `getAutoSaveDraftStorageKey(formId)`, and its storage gets a
 * `signal` that aborts when a newer save replaces the run or the form is reset. `reset` removes that same draft before
 * it clears the form.
 */
export function draftActions(fetch: FormFetch) {
	const storage = createDraftStorage(fetch);
	return [autoSavePlugin({ storage }), formResetPlugin({ storage }), restoreDraftAction(storage)];
}
