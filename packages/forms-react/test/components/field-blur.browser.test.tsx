import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { CheckboxGroupElementRegistration } from '@/components/schema-engine/forms/inputs/form-checkbox-group.registration';
import { DropZoneElementRegistration } from '@/components/schema-engine/forms/inputs/form-drop-zone.registration';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

/** A select's list is a portal, so the real Base UI select the Storybook project uses stands in for the stub. */
vi.mock('@/components/ui/select', () => import('../../.storybook/ui/select'));

const engine = createFormEngine({
	elements: [
		CheckboxGroupElementRegistration,
		DropZoneElementRegistration,
		InputElementRegistration,
		SelectElementRegistration,
	],
});

const required = [{ $type: 'required', message: 'Required' }];

function renderForm(validationMode: 'onBlur' | 'onTouched', elements: Record<string, unknown>[]) {
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'blur-form',
				validationMode,
				steps: [{ id: 'main', title: 'Main', elements }],
			})}
		/>,
	);
}

const topics = {
	$type: 'checkbox-group',
	id: 'topics',
	name: 'topics',
	label: 'Topics',
	options: [
		{ value: 'a', label: 'Alpha' },
		{ value: 'b', label: 'Beta' },
	],
	rules: required,
};
const after = { $type: 'input', id: 'after', name: 'after', label: 'After' };

test('Moving inside a field does not validate it', async () => {
	renderForm('onBlur', [topics, after]);

	await userEvent.tab();
	expect(screen.getByLabelText('Alpha')).toHaveFocus();
	await userEvent.tab();
	expect(screen.getByLabelText('Beta')).toHaveFocus();
	expect(screen.queryByText('Required')).toBeNull();

	await userEvent.tab();
	expect(screen.getByLabelText('After')).toHaveFocus();
	expect(await screen.findByText('Required')).toBeTruthy();
});

test('Leaving a drop zone touches it', async () => {
	renderForm('onTouched', [
		{ $type: 'drop-zone', id: 'files', name: 'files', label: 'Files', rules: required },
		after,
	]);

	await userEvent.tab();
	expect(screen.queryByText('Required')).toBeNull();
	await userEvent.tab();

	expect(await screen.findByText('Required')).toBeTruthy();
});

test('Opening a select does not validate it while the user is in it', async () => {
	renderForm('onBlur', [
		{
			$type: 'select',
			id: 'fruit',
			name: 'fruit',
			label: 'Fruit',
			options: [
				{ value: 'apple', label: 'Apple' },
				{ value: 'pear', label: 'Pear' },
			],
			rules: required,
		},
		after,
	]);

	await userEvent.click(screen.getByRole('combobox', { name: /Fruit/ }));
	await screen.findByRole('option', { name: 'Pear' });
	expect(screen.queryByText('Required')).toBeNull();

	await userEvent.keyboard('{Escape}');
	await userEvent.click(screen.getByLabelText('After'));
	expect(await screen.findByText('Required')).toBeTruthy();
});
