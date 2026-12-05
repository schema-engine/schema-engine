import type { FormConfig } from '@schema-engine/forms';

/**
 * A note that saves a draft while the visitor types, brings it back on the next visit and clears it once sent.
 *
 * @remarks
 * `restore_draft` runs when the form mounts, `auto_save` 800 ms after the last change, and `reset` after a
 * submission that succeeded: it removes the draft the form saved, and the form starts empty again.
 */
export const draftForm: FormConfig = {
	id: 'draft',
	title: 'Leave a note',
	steps: [
		{
			id: 'note',
			title: 'Leave a note',
			elements: [
				{
					$type: 'input',
					id: 'name',
					name: 'name',
					label: 'Name',
					rules: [{ $type: 'required', message: 'Enter your name' }],
				},
				{
					$type: 'textarea',
					id: 'message',
					name: 'message',
					label: 'Message',
					rules: [{ $type: 'required', message: 'Write a message' }],
				},
				{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
			],
		},
	],
	actions: [
		{ id: 'restore', $type: 'restore_draft', triggers: ['form_mount'] },
		{ id: 'trace', $type: 'log_trigger', triggers: ['form_change'] },
		{ id: 'draft', $type: 'auto_save', triggers: [{ trigger: 'form_change', debounce: 800 }] },
		{ id: 'send', $type: 'submit', endpoint: '/api/messages', method: 'POST' },
		{ id: 'clear', $type: 'reset', triggers: ['form_submit_success'] },
	],
};
