import type { FormConfig } from '@schema-engine/forms';

/**
 * A profile that saves the email when the visitor leaves it, and only if the address is valid.
 *
 * @remarks
 * `trace` answers every `field_commit` and writes it to the log. `save` answers the commit of `email` only (`fields`),
 * and only when the value passes the field's rules (`validity`), the `async` rule that asks the server whether the
 * address is taken included: the commit waits for its answer.
 */
export const profileForm: FormConfig = {
	id: 'profile',
	title: 'Your profile',
	steps: [
		{
			id: 'profile',
			title: 'Your profile',
			elements: [
				{ $type: 'input', id: 'name', name: 'name', label: 'Name' },
				{
					$type: 'input',
					id: 'email',
					name: 'email',
					label: 'Email',
					inputType: 'email',
					rules: [
						{ $type: 'required', message: 'Enter your email' },
						{ $type: 'email', message: 'Enter a valid email address' },
						{
							$type: 'async',
							url: '/api/check-email',
							method: 'POST',
							message: 'That address is taken',
						},
					],
				},
			],
		},
	],
	actions: [
		{ id: 'trace', $type: 'log_trigger', triggers: ['field_commit'] },
		{
			id: 'save',
			$type: 'save_field',
			endpoint: '/api/profile',
			triggers: [{ trigger: 'field_commit', fields: ['email'], validity: 'valid' }],
		},
	],
};
