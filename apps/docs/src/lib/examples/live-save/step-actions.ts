import * as z from 'zod/mini';
import { defineAction, type ActionConfigBase } from '@schema-engine/actions';
import { SubmitActionRegistration } from '@schema-engine/forms';
import type { BuilderActionBaseContext, FormActionTrigger } from '@schema-engine/forms';

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

interface SaveProgressConfig extends ActionConfigBase<'save_progress'> {
	endpoint: string;
}

/**
 * The `save_progress` action: sends the step the visitor is on and the values so far to `endpoint`.
 *
 * @remarks
 * On `form_unmount` nothing waits for the request, and the unmount does not abort its `signal`, so `keepalive` lets
 * it finish after the form is gone. A form nobody touched has nothing to save: `metadata.userInteractions` counts the
 * touched fields and the submissions.
 */
export const saveProgressAction = defineFormAction<SaveProgressConfig>({
	$type: 'save_progress',
	schema: z.object({ endpoint: z.string() }),
	metadata: { name: 'Save progress', defaultTriggers: [{ trigger: 'form_change', debounce: 3000 }] },
	execute: async ({ config, trigger, stepId, formData, metadata, fetch, signal }) => {
		if (trigger === 'form_unmount' && metadata.userInteractions === 0) return { success: true };
		const response = await fetch(config.endpoint, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ step: stepId, values: formData }),
			keepalive: trigger === 'form_unmount',
			signal,
		});
		return response.ok ? { success: true } : { success: false, error: `The save returned ${response.status}.` };
	},
});

/** The actions the signup names: the progress save, and the submit that sends the values. */
export const signupActions = [SubmitActionRegistration, saveProgressAction];
