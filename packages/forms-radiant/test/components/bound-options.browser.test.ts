import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import '@/styles/appearance.css';
import '@/styles/hosts.css';
import { afterEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createRoot } from '@ecopages/jsx/client';
import { defineDerivation } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf, fieldOf } from './mount-field';

afterEach(() => document.body.replaceChildren());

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

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations, derivations: [breedsOf] });

async function mount($type: string, chosen: string | readonly string[], onSubmit = vi.fn()) {
	const config = engine.validateForm({
		id: `bound-${$type}`,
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
	const host = document.createElement('div');
	document.body.append(host);
	createRoot(host).render(
		FormRenderer({ config, engine, defaultValues: { animal: 'dog', breed: chosen }, onSubmit }),
	);
	await expect.poll(() => host.querySelector('se-field')).toBeTruthy();
	await expect.poll(() => host.querySelector('input[name="animal"]')).toBeTruthy();
	const container = containerOf(host.querySelector('se-field')!);
	const animal = async (value: string) => {
		const input = host.querySelector<HTMLInputElement>('input[name="animal"]')!;
		input.value = value;
		input.dispatchEvent(new Event('input', { bubbles: true }));
	};
	return { host, container, animal, onSubmit };
}

/** The values of the options one choice host shows, as the host's own surface lists them. */
const shown: Record<string, (host: HTMLElement) => string[]> = {
	select: (host) =>
		Array.from(
			fieldOf(host, 'breed').querySelectorAll('[role="option"]'),
			(option) => option.getAttribute('data-value') ?? '',
		),
	combobox: (host) =>
		Array.from(
			fieldOf(host, 'breed').querySelectorAll('[role="option"]'),
			(option) => option.getAttribute('data-value') ?? '',
		),
	radio: (host) =>
		Array.from(
			fieldOf(host, 'breed').querySelectorAll<HTMLInputElement>('input[type="radio"]'),
			(input) => input.value,
		),
	'checkbox-group': (host) =>
		Array.from(
			fieldOf(host, 'breed').querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
			(input) => input.value,
		),
};

describe.each([
	['select', 'lab'],
	['combobox', 'lab'],
	['radio', 'lab'],
	['checkbox-group', ['lab']],
] as const)('%s with options bound to a derivation', ($type, chosen) => {
	test('shows the options the derivation answered and the ones of the next answer', async () => {
		const { host, animal } = await mount($type, chosen);
		await expect.poll(() => shown[$type]!(host)).toEqual(['lab', 'pug']);

		await animal('cat');

		await expect.poll(() => shown[$type]!(host)).toEqual(['siamese', 'persian']);
	});

	test('keeps a choice the new list does not hold and never writes another value for it', async () => {
		const { host, container, animal } = await mount($type, chosen);
		await expect.poll(() => shown[$type]!(host)).toEqual(['lab', 'pug']);

		await animal('cat');
		await expect.poll(() => shown[$type]!(host)).toEqual(['siamese', 'persian']);
		await new Promise((resolve) => setTimeout(resolve, 100));

		expect(container.getSnapshot().values).toMatchObject({ breed: chosen });
		await animal('dog');
		await expect.poll(() => shown[$type]!(host)).toEqual(['lab', 'pug']);
		expect(container.getSnapshot().values).toMatchObject({ breed: chosen });
	});

	test('refuses a submission whose choice the list does not hold, and takes it once the list holds it', async () => {
		const { host, animal, onSubmit } = await mount($type, chosen);
		await animal('cat');
		await expect.poll(() => shown[$type]!(host)).toEqual(['siamese', 'persian']);

		host.querySelector<HTMLElement>('button[type="submit"], [type="submit"]')!.click();
		await new Promise((resolve) => setTimeout(resolve, 150));
		expect(onSubmit).not.toHaveBeenCalled();

		await animal('dog');
		await expect.poll(() => shown[$type]!(host)).toEqual(['lab', 'pug']);
		host.querySelector<HTMLElement>('button[type="submit"], [type="submit"]')!.click();

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'dog', breed: chosen });
	});
});
