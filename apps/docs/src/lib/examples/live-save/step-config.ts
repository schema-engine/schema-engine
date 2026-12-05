import type { FormConfig } from '@schema-engine/forms';

/**
 * A two-step signup that saves its progress 3 s after the last change, when the visitor moves on and when the form
 * goes away.
 *
 * @remarks
 * The debounce is longer than a visitor's pause on purpose: what is saved when they press Next or Join straight
 * after typing is the run the runtime started for them, not one that timed out. The runtime starts a pending
 * debounced run before `step_leave`, before `form_submit_start` and when the form unmounts, so the entry needs no
 * `form_unmount` item to save what is left.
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
			id: 'progress',
			$type: 'save_progress',
			endpoint: '/api/progress',
			triggers: [{ trigger: 'form_change', debounce: 3000 }],
		},
		{ id: 'join', $type: 'submit', endpoint: '/api/signups', method: 'POST' },
	],
};
