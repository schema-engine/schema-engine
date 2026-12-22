import { render, screen } from '@testing-library/react';
import { page } from 'vitest/browser';
import { beforeEach, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { ComboboxElementRegistration } from '@/components/schema-engine/forms/inputs/form-combobox.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import { PhoneInput } from '../../../../registry/shared/primitives/phone-input';

const engine = createFormEngine({ elements: [ComboboxElementRegistration] });

const comboboxForm = engine.validateForm({
	id: 'narrow',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'combobox',
					id: 'pick',
					name: 'pick',
					label: 'Pick',
					options: [{ value: 'a', label: 'Alpha' }],
				},
			],
		},
	],
});

/** Narrower than the 300px the phone popup takes where it has room. */
beforeEach(() => page.viewport(300, 700));

test.each([
	['combobox', <FormRenderer engine={engine} config={comboboxForm} />, 'Pick', 'listbox'],
	['phone input', <PhoneInput defaultCountry="DE" />, 'Phone number country: Germany', 'dialog'],
] as const)('the popup of the %s fits a page narrower than it', async (_, element, name, role) => {
	render(element);

	screen.getByRole('button', { name }).click();
	await screen.findByRole(role);

	const root = document.documentElement;
	await expect.poll(() => root.scrollWidth).toBe(root.clientWidth);
});
