import { expect, test } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { ArrayElementRegistration } from '@/components/schema-engine/forms/inputs/form-array-elements.registration';

const engine = createFormEngine({ elements: [InputElementRegistration, ArrayElementRegistration] });

const config = engine.validateForm({
	id: 'locked-rows',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'mode', name: 'mode', label: 'Mode' },
				{
					$type: 'arrayElements',
					id: 'contacts',
					name: 'contacts',
					label: 'Contacts',
					constraints: [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }],
					elements: [{ $type: 'input', id: 'contact-email', name: 'email', label: 'Email' }],
				},
			],
		},
	],
});

const buttons = () => screen.getAllByRole('button').map((button) => (button as HTMLButtonElement).disabled);

test('the add and remove buttons of an array follow a disable constraint that changes', async () => {
	render(<FormRenderer engine={engine} config={config} defaultValues={{ contacts: [{ email: '' }] }} />);
	const mode = screen.getByRole('textbox', { name: 'Mode' });
	expect(buttons()).toEqual([false, false]);

	await userEvent.type(mode, 'lock');
	await waitFor(() => expect(buttons()).toEqual([true, true]));

	await userEvent.clear(mode);
	await waitFor(() => expect(buttons()).toEqual([false, false]));
});
