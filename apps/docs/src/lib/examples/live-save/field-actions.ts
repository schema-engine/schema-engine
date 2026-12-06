import * as z from 'zod/mini';
import { defineAction, type ActionConfigBase } from '@schema-engine/actions';
import type { BuilderActionBaseContext, FormActionTrigger } from '@schema-engine/forms';

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

interface SaveFieldConfig extends ActionConfigBase<'save_field'> {
	endpoint: string;
}

/**
 * The `save_field` action: sends the field the visitor left, and its value, to `endpoint`.
 *
 * @remarks
 * The request goes through `context.fetch`, the engine's, and carries the action's `signal`, so a reset or an unmount
 * can stop it. Each field has its own lane: a second commit of the same field waits for the first save to finish.
 */
export const saveFieldAction = defineFormAction<SaveFieldConfig>({
	$type: 'save_field',
	schema: z.object({ endpoint: z.string() }),
	metadata: { name: 'Save field', defaultTriggers: ['field_commit'] },
	execute: async ({ config, field, fetch, signal }) => {
		if (!field) return { success: true };
		const response = await fetch(config.endpoint, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ [field.path]: field.value }),
			signal,
		});
		return response.ok ? { success: true } : { success: false, error: `The save returned ${response.status}.` };
	},
});
