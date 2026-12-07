import * as z from 'zod/mini';
import { defineAction, type ActionConfigBase } from '@schema-engine/actions';
import { createFormEngine, type BuilderActionBaseContext, type FormActionTrigger } from '@schema-engine/forms';
import { textRegistration } from './engine';

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

interface SaveConfig extends ActionConfigBase<'save'> {
	endpoint: string;
}

export const saveAction = defineFormAction<SaveConfig>({
	$type: 'save',
	schema: z.object({ endpoint: z.string() }),
	metadata: { name: 'Save', defaultTriggers: [{ trigger: 'form_change', debounce: 800 }] },
	execute: async ({ config, trigger, field, changed, invalid, formData, fetch, signal }) => {
		const body = field ? { [field.path]: field.value } : { formData, changed, invalid };
		const response = await fetch(config.endpoint, {
			method: 'POST',
			body: JSON.stringify({ trigger, ...body }),
			signal,
		});
		return response.ok ? { success: true } : { success: false, error: `Save failed with ${response.status}` };
	},
});

export const saveEngine = createFormEngine({ elements: [textRegistration], actions: [saveAction] });

export const profileForm = saveEngine.defineForm({
	id: 'profile',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'text', name: 'name' },
				{ $type: 'text', name: 'email', rules: [{ $type: 'required' }, { $type: 'email' }] },
			],
		},
	],
	actions: [
		{
			$type: 'save',
			id: 'save-email',
			endpoint: '/api/profile',
			triggers: [{ trigger: 'field_commit', fields: ['email'], validity: 'valid', debounce: 300 }],
		},
		{
			$type: 'save',
			id: 'save-draft',
			endpoint: '/api/draft',
			triggers: [{ trigger: 'form_change', fields: ['name'], debounce: { wait: 1000, maxWait: 5000 } }],
		},
		{
			$type: 'save',
			id: 'audit',
			endpoint: '/api/audit',
			triggers: ['form_mount', 'form_unmount', 'form_reset', 'form_submit_invalid'],
		},
	],
});
