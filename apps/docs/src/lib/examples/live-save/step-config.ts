import type { FormConfig } from '@schema-engine/forms';

/**
 * A two-step signup that saves its progress 3 s after the last change, when the visitor moves on and when the form
 * goes away.
 *
 * @remarks
 * The debounce is longer than a visitor's pause on purpose: what is saved when they press Next or Send straight
 * after typing is the run the runtime started for them, not one that timed out. `form_unmount` takes no options and
 * saves what is left when the form is removed.
 */
export const signupForm: FormConfig = {
	id: 'signup',
	title: 'Sign up',
	steps: [
		{
			id: 'account',
			title: 'Account',
			elements: [
				{
					$type: 'input',
					id: 'name',
					name: 'name',
					label: 'Name',
					rules: [{ $type: 'required', message: 'Enter your name' }],
				},
				{
					$type: 'input',
					id: 'email',
					name: 'email',
					label: 'Email',
					inputType: 'email',
					rules: [
						{ $type: 'required', message: 'Enter your email' },
						{ $type: 'email', message: 'Enter a valid email address' },
					],
				},
			],
		},
		{
			id: 'profile',
			title: 'Profile',
			elements: [
				{ $type: 'textarea', id: 'bio', name: 'bio', label: 'About you' },
				{ $type: 'submit', id: 'join', name: 'join', label: 'Join' },
			],
		},
	],
	actions: [
		{
			id: 'trace',
			$type: 'log_trigger',
			triggers: ['step_leave', 'step_change', 'form_submit_start', 'form_unmount'],
		},
		{
			id: 'progress',
			$type: 'save_progress',
			endpoint: '/api/progress',
			triggers: [{ trigger: 'form_change', debounce: 3000 }, 'form_unmount'],
		},
		{ id: 'join', $type: 'submit', endpoint: '/api/signups', method: 'POST' },
	],
};
