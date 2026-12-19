import { createFormEngine } from '@schema-engine/forms';
import { createRoot } from '@ecopages/jsx/client';
import { FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { acmeRadioRegistration } from '../../../../test-utils/skill-examples/radiant/acme-radio';

afterEach(() => document.body.replaceChildren());

test('a radio with its own markup submits the number its option declares', async () => {
	const engine = createFormEngine({ elements: [...schemaFormRegistrations, acmeRadioRegistration] });
	const config = engine.defineForm({
		id: 'meals',
		steps: [
			{
				id: 'main',
				title: 'Meals',
				elements: [
					{
						$type: 'radio',
						id: 'food',
						name: 'food',
						label: 'Food',
						options: [
							{ value: 3, label: 'Soup' },
							{ value: 4, label: 'Salad' },
						],
					},
					{ $type: 'submit', label: 'Send' },
				],
			},
		],
	});
	const onSubmit = vi.fn();
	const host = document.createElement('div');
	document.body.append(host);
	createRoot(host).render(FormRenderer({ engine, config, onSubmit }));
	const soup = () => host.querySelector<HTMLInputElement>('acme-radio input[value="3"]');
	await expect.poll(soup).toBeTruthy();

	await userEvent.click(soup()!.closest('label')!);
	await userEvent.click(host.querySelector<HTMLElement>('[type="submit"]')!);

	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	expect(onSubmit.mock.calls[0]?.[0]).toEqual({ food: 3 });
});
