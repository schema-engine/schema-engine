import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { userEvent } from 'vitest/browser';
import { expect, test, vi } from 'vitest';
import { createFormEngine, defineDerivation } from '@schema-engine/forms';
import * as z from 'zod/mini';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormContext } from '@/hooks';

const BREEDS = {
	dog: [
		{ value: 'lab', label: 'Labrador' },
		{ value: 'pug', label: 'Pug' },
	],
	cat: [
		{ value: 'siamese', label: 'Siamese' },
		{ value: 'persian', label: 'Persian' },
	],
};

const breedsOf = defineDerivation({
	$type: 'breeds-of',
	metadata: { name: 'Breeds of an animal' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(z.strictObject({ value: z.string(), label: z.string() })),
	derive: ({ inputs }) => [...BREEDS[inputs.animal]],
});

const engine = createFormEngine({ elements: [SelectElementRegistration], derivations: [breedsOf] });

const config = engine.validateForm({
	id: 'breeds',
	derivations: [{ $type: 'breeds-of', id: 'list', inputs: { animal: 'animal' } }],
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'select',
					id: 'animal',
					name: 'animal',
					label: 'Animal',
					options: [
						{ value: 'dog', label: 'Dog' },
						{ value: 'cat', label: 'Cat' },
					],
				},
				{ $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'list' } },
			],
		},
	],
});

/** Changes the animal from code: an open list covers the page, so a user cannot. */
function AnimalFromCode() {
	const { setValue } = useFormContext();
	useEffect(() => {
		const change = () => setValue('animal', 'cat');
		window.addEventListener('test:cat', change);
		return () => window.removeEventListener('test:cat', change);
	}, [setValue]);
	return null;
}

const listSettles = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

test.each(['closed', 'open'])(
	'a list that changes under the %s Radix select writes nothing into the form',
	async (state) => {
		let breed: unknown = 'lab';
		render(
			<FormRenderer
				engine={engine}
				config={config}
				defaultValues={{ animal: 'dog', breed: 'lab' }}
				onChange={(data) => {
					breed = data.breed;
				}}
				onSubmit={vi.fn()}
			>
				<AnimalFromCode />
			</FormRenderer>,
		);
		const trigger = screen.getByRole('combobox', { name: 'Breed' });
		await userEvent.click(trigger);
		await screen.findByRole('option', { name: 'Labrador' });
		await userEvent.keyboard('{ArrowDown}');
		if (state === 'closed') await userEvent.keyboard('{Escape}');

		act(() => void window.dispatchEvent(new Event('test:cat')));
		await listSettles();

		expect(trigger).toHaveAttribute('aria-expanded', String(state === 'open'));
		expect(breed).toBe('lab');

		if (state === 'closed') await userEvent.click(trigger);
		await userEvent.click(await screen.findByRole('option', { name: 'Siamese' }));
		await expect.poll(() => breed).toBe('siamese');
	},
);
