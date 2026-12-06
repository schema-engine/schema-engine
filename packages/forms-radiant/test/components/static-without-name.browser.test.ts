import { afterEach, describe, expect, test } from 'vitest';
import { createRoot } from '@ecopages/jsx/client';
import { userEvent } from 'vitest/browser';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { CardRecipe } from '@/recipes';

afterEach(() => {
	document.body.replaceChildren();
});

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations, recipes: [CardRecipe] });

const hideOn = (field: string) => [{ $type: 'hide', field, operator: 'equals', value: 'hide' }];

async function mount(elements: unknown[]) {
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({
		id: 'statics',
		view: { $type: 'card' },
		steps: [{ id: 'main', title: 'Main', elements }],
	});
	createRoot(host).render(FormRenderer({ config, engine, onSubmit: async () => undefined }));
	await expect.poll(() => host.querySelector('rui-form button[type="submit"]')).toBeTruthy();
	return host;
}

const button = (host: HTMLElement, label: string) =>
	Array.from(host.querySelectorAll<HTMLButtonElement>('button[type="submit"]')).find(
		(candidate) => candidate.textContent?.trim() === label,
	);

const shown = (host: HTMLElement, label: string) => {
	const found = button(host, label);
	return Boolean(found && found.closest('[hidden]') === null);
};

describe('a static element without a name', () => {
	test('renders at the top and inside a fieldset', async () => {
		const host = await mount([
			{ $type: 'submission-alert' },
			{ $type: 'fieldSet', name: 'address', elements: [{ $type: 'submit', label: 'Inner' }] },
			{ $type: 'submit', label: 'Send' },
		]);

		await expect.poll(() => shown(host, 'Send')).toBe(true);
		await expect.poll(() => shown(host, 'Inner')).toBe(true);
	});

	test('follows its constraints by its id, at the top and inside a fieldset', async () => {
		const host = await mount([
			{ $type: 'input', name: 'city', label: 'City' },
			{ $type: 'submit', id: 'send', label: 'Send', constraints: hideOn('city') },
			{
				$type: 'fieldSet',
				name: 'address',
				elements: [
					{ $type: 'input', name: 'street', label: 'Street' },
					{ $type: 'submit', id: 'inner', label: 'Inner', constraints: hideOn('street') },
				],
			},
		]);
		const input = (name: string) => host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;

		await expect.poll(() => shown(host, 'Send')).toBe(true);
		await userEvent.type(input('city'), 'hide');
		await expect.poll(() => shown(host, 'Send')).toBe(false);

		await expect.poll(() => shown(host, 'Inner')).toBe(true);
		await userEvent.type(input('address.street'), 'hide');
		await expect.poll(() => shown(host, 'Inner')).toBe(false);
	});

	test('a static element with a name still renders it', async () => {
		const host = await mount([{ $type: 'submit', name: 'intent', label: 'Send' }]);

		expect(button(host, 'Send')?.getAttribute('name')).toBe('intent');
	});
});
