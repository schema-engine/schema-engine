import * as z from 'zod/mini';
import { defineAction, type ActionConfigBase } from '@schema-engine/actions';
import type { BuilderActionBaseContext, FormActionTrigger } from '@schema-engine/forms';

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

interface SaveProgressConfig extends ActionConfigBase<'save_progress'> {
	endpoint: string;
}

/**
 * The `save_progress` action: sends the step the visitor is on and the values so far to `endpoint`.
 *
 * @remarks
 * The request carries the action's `signal`. A reset aborts it, and a newer run replaces it, but a move to the next
 * step, a submit or an unmount does not: the runtime starts the pending run and lets it finish.
 */
export const saveProgressAction = defineFormAction<SaveProgressConfig>({
	$type: 'save_progress',
	schema: z.object({ endpoint: z.string() }),
	metadata: { name: 'Save progress', defaultTriggers: [{ trigger: 'form_change', debounce: 3000 }] },
	execute: async ({ config, stepId, formData, fetch, signal }) => {
		const response = await fetch(config.endpoint, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ step: stepId, values: formData }),
			signal,
		});
		return response.ok ? { success: true } : { success: false, error: `The save returned ${response.status}.` };
	},
});
