import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, defineDerivation } from '@schema-engine/forms';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { CheckboxGroupElementRegistration } from '@/components/schema-engine/forms/inputs/form-checkbox-group.registration';
import { ComboboxElementRegistration } from '@/components/schema-engine/forms/inputs/form-combobox.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { RadioElementRegistration } from '@/components/schema-engine/forms/inputs/form-radio.registration';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

const BREEDS = {
	dog: [{ value: 'lab', label: 'Labrador' }],
	cat: [{ value: 'siamese', label: 'Siamese' }],
};

const breedsOf = defineDerivation({
	$type: 'breeds-of',
	metadata: { name: 'Breeds of an animal' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(z.strictObject({ value: z.string(), label: z.string() })),
	derive: ({ inputs }) => [...BREEDS[inputs.animal]],
});

const engine = createFormEngine({
	elements: [
		InputElementRegistration,
		SubmitButtonElementRegistration,
		RadioElementRegistration,
		SelectElementRegistration,
		ComboboxElementRegistration,
		CheckboxGroupElementRegistration,
	],
	derivations: [breedsOf],
});

describe.each([
	['radio', 'lab'],
	['select', 'lab'],
	['combobox', 'lab'],
	['checkbox-group', ['lab']],
])('the registry %s with options bound to a derivation', ($type, chosen) => {
	const config = engine.validateForm({
		id: `shared-bound-${$type}`,
		derivations: [{ $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'animal', name: 'animal', label: 'Animal' },
					{ $type, id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});

	test('hydrates a choice its list does not hold without a warning, keeps it and refuses it until the list holds it', async () => {
		const onSubmit = vi.fn();
		const tree = (
			<FormRenderer
				engine={engine}
				config={config}
				defaultValues={{ animal: 'cat', breed: chosen }}
				onSubmit={onSubmit}
			/>
		);
		const host = document.createElement('div');
		host.innerHTML = renderToString(tree);
		document.body.append(host);
		const logged = vi.spyOn(console, 'error');

		await act(async () => {
			render(tree, { container: host, hydrate: true });
		});
		expect(logged).not.toHaveBeenCalled();

		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(onSubmit).not.toHaveBeenCalled();

		await userEvent.fill(screen.getByRole('textbox', { name: 'Animal' }), 'dog');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'dog', breed: chosen });

		logged.mockRestore();
		host.remove();
	});
});
