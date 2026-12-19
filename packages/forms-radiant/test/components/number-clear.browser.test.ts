import { createRoot } from '@ecopages/jsx/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { lazySchemaFormRegistrations } from '@/registrations/lazy';

afterEach(() => document.body.replaceChildren());

const elements = [
	{ $type: 'number', id: 'seats', name: 'seats', label: 'Seats', defaultValue: 5 },
	{
		$type: 'arrayElements',
		id: 'guests',
		name: 'guests',
		label: 'Guests',
		minItems: 1,
		elements: [{ $type: 'number', id: 'age', name: 'age', label: 'Age', defaultValue: 30 }],
	},
];

test.each([
	['eager', schemaFormRegistrations],
	['lazy', lazySchemaFormRegistrations],
])(
	'a number cleared by the user is submitted as an empty text, not left out, with %s registrations',
	async (_, registrations) => {
		const engine = createRadiantFormEngine({ elements: registrations });
		const host = document.createElement('div');
		document.body.append(host);
		let submitted: unknown;
		createRoot(host).render(
			FormRenderer({
				engine,
				config: engine.validateForm({ id: 'clear', steps: [{ id: 'main', title: 'Main', elements }] }),
				onSubmit: (data: unknown) => {
					submitted = data;
				},
			}),
		);
		const numbers = () => [...host.querySelectorAll<HTMLInputElement>('se-number input')];
		await expect.poll(() => numbers().map((input) => input.value)).toEqual(['5', '30']);

		for (const input of numbers()) await userEvent.clear(input);
		host.querySelector('form')!.requestSubmit();

		await expect.poll(() => submitted).toStrictEqual({ seats: '', guests: [''] });
	},
);
