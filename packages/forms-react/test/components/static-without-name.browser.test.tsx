import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { FieldSetRegistration } from '@/components/schema-engine/forms/inputs/form-fieldset.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { SubmissionAlertElementRegistration } from '@/components/schema-engine/forms/content/form-submission-alert.registration';

const engine = createFormEngine({
	elements: [
		InputElementRegistration,
		FieldSetRegistration,
		SubmitButtonElementRegistration,
		SubmissionAlertElementRegistration,
	],
});

const hideOn = (field: string) => [{ $type: 'hide', field, operator: 'equals', value: 'hide' }] as const;

function renderForm(elements: unknown[]) {
	const config = engine.validateForm({ id: 'statics', steps: [{ id: 'main', title: 'Main', elements }] });
	render(<FormRenderer config={config} engine={engine} onSubmit={() => undefined} />);
}

describe('a static element without a name', () => {
	test('renders at the top and inside a fieldset', async () => {
		renderForm([
			{ $type: 'submission-alert' },
			{ $type: 'fieldSet', name: 'address', elements: [{ $type: 'submit', label: 'Inner' }] },
			{ $type: 'submit', label: 'Send' },
		]);

		await expect.element(screen.getByRole('button', { name: 'Send' })).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Inner' })).toBeVisible();
	});

	test('follows its constraints by its id, at the top and inside a fieldset', async () => {
		renderForm([
			{ $type: 'input', id: 'city', name: 'city', label: 'City' },
			{ $type: 'submit', id: 'send', label: 'Send', constraints: hideOn('city') },
			{
				$type: 'fieldSet',
				name: 'address',
				elements: [
					{ $type: 'input', id: 'street', name: 'street', label: 'Street' },
					{ $type: 'submit', id: 'inner', label: 'Inner', constraints: hideOn('street') },
				],
			},
		]);

		await expect.element(screen.getByRole('button', { name: 'Send' })).toBeVisible();
		await userEvent.type(screen.getByLabelText('City'), 'hide');
		await expect.poll(() => screen.queryByRole('button', { name: 'Send' })).toBeNull();

		await expect.element(screen.getByRole('button', { name: 'Inner' })).toBeVisible();
		await userEvent.type(screen.getByLabelText('Street'), 'hide');
		await expect.poll(() => screen.queryByRole('button', { name: 'Inner' })).toBeNull();
	});

	test('a static element with a name still renders it', async () => {
		renderForm([{ $type: 'submit', name: 'intent', label: 'Send' }]);

		await expect.element(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('name', 'intent');
	});
});
