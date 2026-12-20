import { createRoot } from '@ecopages/jsx/client';
import { FormController, FormRenderer } from '@schema-engine/forms-radiant';
import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { engine } from './radiant-control-field';

afterEach(() => document.body.replaceChildren());

test('the fields of the design system submit the numbers their options and their thumb declare', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const onSubmit = vi.fn();
	const config = engine.validateForm({
		id: 'review',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{
						$type: 'select',
						id: 'stars',
						name: 'stars',
						label: 'Stars',
						placeholder: 'Pick a rating',
						options: [
							{ value: 1, label: 'One' },
							{ value: 2, label: 'Two' },
						],
					},
					{ $type: 'slider', id: 'score', name: 'score', label: 'Score', max: 10, defaultValue: 4 },
					{ $type: 'submit', label: 'Send' },
				],
			},
		],
	});
	createRoot(host).render(FormRenderer({ config, engine, onSubmit }));
	await expect.poll(() => host.querySelector('se-field')).toBeTruthy();
	await expect.poll(() => new FormController(host.querySelector<HTMLElement>('se-field')!).container).toBeTruthy();

	await userEvent.click(host.querySelector<HTMLElement>('acme-select [data-select-trigger]')!);
	await userEvent.click(host.querySelector<HTMLElement>('acme-select [role="option"][data-value="2"]')!);
	host.querySelector<HTMLElement>('acme-slider [data-thumb="value"]')!.focus();
	await userEvent.keyboard('{ArrowRight}');
	await expect.poll(() => host.querySelector('acme-slider output')!.textContent).toBe('5');
	await userEvent.click(host.querySelector<HTMLElement>('[type="submit"]')!);

	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	expect(onSubmit.mock.calls[0]?.[0]).toEqual({ stars: 2, score: 5 });
});
