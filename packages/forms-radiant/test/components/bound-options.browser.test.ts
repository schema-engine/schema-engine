import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import '@/styles/appearance.css';
import '@/styles/hosts.css';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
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

/** Two lists whose options are spelled alike and hold values of different types, the second with a description. */
const codesOf = defineDerivation({
	$type: 'codes-of',
	metadata: { name: 'Codes of an animal' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(
		z.strictObject({
			value: z.union([z.string(), z.number()]),
			label: z.string(),
			description: z.optional(z.string()),
		}),
	),
	derive: ({ inputs }) =>
		inputs.animal === 'dog'
			? [
					{ value: 1, label: 'One' },
					{ value: 2, label: 'Two' },
				]
			: [
					{ value: '1', label: 'Uno', description: 'As text' },
					{ value: '2', label: 'Dos' },
				],
});

/** The breeds of a dog, the first of which cannot be chosen for a cat. */
const stockedOf = defineDerivation({
	$type: 'stocked-of',
	metadata: { name: 'Breeds in stock' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(z.strictObject({ value: z.string(), label: z.string(), disabled: z.boolean() })),
	derive: ({ inputs }) =>
		BREEDS.dog.map((option) => ({ ...option, disabled: inputs.animal === 'cat' && option.value === 'lab' })),
});

/** The breeds of an animal from a server the test answers. */
function slowBreeds() {
	const calls: Array<{ resolve(disabled?: string): void; reject(): void }> = [];
	const registration = defineDerivation({
		$type: 'slow-breeds',
		metadata: { name: 'Breeds from a server' },
		schema: z.strictObject({}),
		input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
		output: z.array(z.strictObject({ value: z.string(), label: z.string(), disabled: z.optional(z.boolean()) })),
		async: true,
		derive: ({ inputs }) =>
			new Promise<Array<{ value: string; label: string; disabled?: boolean }>>((resolve, reject) => {
				calls.push({
					resolve: (disabled) =>
						resolve([
							...(disabled ? [{ value: disabled, label: disabled, disabled: true }] : []),
							...BREEDS[inputs.animal],
						]),
					reject: () => reject(new Error('offline')),
				});
			}),
	});
	return { calls, registration };
}

const engine = createRadiantFormEngine({
	elements: schemaFormRegistrations,
	derivations: [breedsOf, codesOf, stockedOf],
});

async function mount(
	$type: string,
	chosen: unknown,
	{
		source = 'breeds-of',
		multiple,
		from = engine,
		animal: first = 'dog',
		disabled,
	}: { source?: string; multiple?: true; from?: typeof engine; animal?: string; disabled?: true } = {},
	onSubmit = vi.fn(),
) {
	const config = from.validateForm({
		id: `bound-${$type}`,
		derivations: [{ $type: source, id: 'breeds', inputs: { animal: 'animal' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'animal', name: 'animal', label: 'Animal' },
					{
						$type,
						id: 'breed',
						name: 'breed',
						label: 'Breed',
						options: { $from: 'breeds' },
						...(multiple && { multiple }),
						...(disabled && { disabled }),
					},
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});
	const host = document.createElement('div');
	document.body.append(host);
	createRoot(host).render(
		FormRenderer({ config, engine: from, defaultValues: { animal: first, breed: chosen }, onSubmit }),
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

/** The values of the options one choice host shows as chosen. */
function selected(host: HTMLElement): string[] {
	const field = fieldOf(host, 'breed');
	return [
		...Array.from(
			field.querySelectorAll('[role="option"][aria-selected="true"]'),
			(option) => option.getAttribute('data-value') ?? '',
		),
		...Array.from(field.querySelectorAll<HTMLInputElement>('input:checked'), (input) => input.value),
	];
}

/** Picks the option of `value` as a visitor does. */
async function pick($type: string, host: HTMLElement, value: string) {
	const field = fieldOf(host, 'breed');
	if ($type === 'checkbox-group' || $type === 'radio') {
		field.querySelector<HTMLInputElement>(`input[value="${value}"]`)!.click();
		return;
	}
	const combobox = field.querySelector<HTMLInputElement>('[data-combobox-input]');
	// A single combobox lists what matches the text in its input, which holds the label of the chosen option.
	if (combobox?.value) await userEvent.fill(combobox, value);
	else await userEvent.click(field.querySelector<HTMLElement>('[data-select-trigger], [data-combobox-trigger]')!);
	await userEvent.click(field.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)!);
	// Escape in a combobox whose list is closed clears it.
	if (field.querySelector('[aria-expanded="true"]')) await userEvent.keyboard('{Escape}');
}

const submit = (host: HTMLElement) => host.querySelector<HTMLElement>('[type="submit"]')!.click();

describe.each([
	['select', 1],
	['combobox', 1],
	['radio', 1],
	['checkbox-group', [1]],
] as const)('%s whose next list spells a chosen value with another type', ($type, chosen) => {
	test('shows the option spelled like the value as chosen, keeps the value and has the form refuse it', async () => {
		const { host, container, animal, onSubmit } = await mount($type, chosen, { source: 'codes-of' });
		await expect.poll(() => selected(host)).toEqual(['1']);

		await animal('cat');
		await expect.poll(() => fieldOf(host, 'breed').textContent).toContain('Uno');
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(selected(host)).toEqual(['1']);
		expect(container.getSnapshot().values.breed).toEqual(chosen);
		submit(host);
		await new Promise((resolve) => setTimeout(resolve, 150));
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('shows it on a disabled control as well', async () => {
		const { host } = await mount($type, chosen, { source: 'codes-of', animal: 'cat', disabled: true });

		await expect.poll(() => selected(host)).toEqual(['1']);
		if ($type === 'combobox') {
			const input = fieldOf(host, 'breed').querySelector<HTMLInputElement>('[data-combobox-input]')!;
			await expect.poll(() => input.value).toBe('Uno');
		}
	});

	test('shows the description of an option of a list that arrives', async () => {
		const { host, animal } = await mount($type, chosen, { source: 'codes-of' });
		await animal('cat');

		await expect
			.poll(() => fieldOf(host, 'breed').querySelector('[data-option-description]')?.textContent)
			.toBe('As text');
	});
});

describe.each([
	['select', true],
	['combobox', true],
	['checkbox-group', undefined],
] as const)('%s holding a choice its list declares with another type', ($type, multiple) => {
	test('writes the value the option declares with the next pick, so the form can be sent', async () => {
		const { host, container, onSubmit } = await mount($type, [1], {
			source: 'codes-of',
			animal: 'cat',
			multiple,
		});
		await expect.poll(() => selected(host)).toEqual(['1']);

		await pick($type, host, '2');
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(container.getSnapshot().values.breed).toEqual(['1', '2']);
		submit(host);

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', breed: ['1', '2'] });
	});
});

describe.each([
	['select', true],
	['combobox', true],
	['checkbox-group', undefined],
] as const)('%s holding several choices its next list has none of', ($type, multiple) => {
	test('writes what the visitor picks from the new list without them, so the form can be sent', async () => {
		const { host, container, animal, onSubmit } = await mount($type, ['lab'], { multiple });
		await expect.poll(() => shown[$type]!(host)).toEqual(['lab', 'pug']);
		await animal('cat');
		await expect.poll(() => shown[$type]!(host)).toEqual(['siamese', 'persian']);
		expect(container.getSnapshot().values.breed).toEqual(['lab']);

		await pick($type, host, 'siamese');
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(container.getSnapshot().values.breed).toEqual(['siamese']);
		submit(host);

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', breed: ['siamese'] });
	});
});

describe.each([
	['select', undefined, 'lab', 'pug'],
	['combobox', undefined, 'lab', 'pug'],
	['radio', undefined, 'lab', 'pug'],
	['checkbox-group', undefined, ['lab'], ['lab', 'pug']],
] as const)('%s whose list changes after the visitor chose', ($type, multiple, chosen, picked) => {
	test('keeps what the visitor picked, and never the start value again', async () => {
		const { host, container, animal, onSubmit } = await mount($type, chosen, { multiple });
		await expect.poll(() => shown[$type]!(host)).toEqual(['lab', 'pug']);
		await pick($type, host, 'pug');
		await expect.poll(() => container.getSnapshot().values.breed).toEqual(picked);

		await animal('cat');
		await expect.poll(() => shown[$type]!(host)).toEqual(['siamese', 'persian']);
		await animal('dog');
		await expect.poll(() => shown[$type]!(host)).toEqual(['lab', 'pug']);

		await expect.poll(() => selected(host)).toEqual([picked].flat());
		submit(host);
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'dog', breed: picked });
	});
});

describe.each([
	['select', true],
	['combobox', true],
	['checkbox-group', undefined],
] as const)('%s holding several choices', ($type, multiple) => {
	test('keeps a choice the old list lacks or disables while the next one is coming or has failed', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { calls, registration } = slowBreeds();
		const from = createRadiantFormEngine({ elements: schemaFormRegistrations, derivations: [registration] });
		const { host, container, animal } = await mount($type, ['lab', 'pug'], {
			source: 'slow-breeds',
			multiple,
			from,
			animal: 'cat',
		});
		await expect.poll(() => calls.length).toBe(1);
		calls[0]!.resolve('lab');
		await expect.poll(() => shown[$type]!(host)).toEqual(['lab', 'siamese', 'persian']);

		await animal('dog');
		await expect.poll(() => calls.length).toBe(2);
		await pick($type, host, 'siamese');

		await expect.poll(() => container.getSnapshot().values.breed).toEqual(['lab', 'pug', 'siamese']);
		calls[1]!.reject();
		await expect.poll(() => fieldOf(host, 'breed').textContent).toContain('Siamese');
		await new Promise((resolve) => setTimeout(resolve, 100));
		await pick($type, host, 'persian');

		await expect.poll(() => container.getSnapshot().values.breed).toEqual(['lab', 'pug', 'siamese', 'persian']);
	});

	test('leaves out a chosen option the new list disables when the visitor picks, so the form can be sent', async () => {
		const { host, container, animal, onSubmit } = await mount($type, ['lab'], { source: 'stocked-of', multiple });
		await expect.poll(() => selected(host)).toEqual(['lab']);
		await animal('cat');
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(container.getSnapshot().values.breed).toEqual(['lab']);

		await pick($type, host, 'pug');

		await expect.poll(() => container.getSnapshot().values.breed).toEqual(['pug']);
		submit(host);
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', breed: ['pug'] });
	});
});

/** The top of the scale an animal's age is picked on. */
const oldestOf = defineDerivation({
	$type: 'oldest-of',
	metadata: { name: 'Oldest age of an animal' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.number(),
	derive: ({ inputs }) => (inputs.animal === 'dog' ? 20 : 30),
});

test('a bound field element of no choice keeps what the visitor set when its result changes', async () => {
	const from = createRadiantFormEngine({
		elements: schemaFormRegistrations.map((registration) =>
			registration.$type === 'slider' ? { ...registration, bindable: ['max'] as const } : registration,
		),
		derivations: [oldestOf],
	});
	const config = from.validateForm({
		id: 'bound-slider',
		derivations: [{ $type: 'oldest-of', id: 'oldest', inputs: { animal: 'animal' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'animal', name: 'animal', label: 'Animal' },
					{ $type: 'slider', id: 'age', name: 'age', label: 'Age', max: { $from: 'oldest' } },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});
	const host = document.createElement('div');
	document.body.append(host);
	const onSubmit = vi.fn();
	createRoot(host).render(
		FormRenderer({ config, engine: from, defaultValues: { animal: 'dog', age: 10 }, onSubmit }),
	);
	const thumb = () => host.querySelector<HTMLInputElement>('se-slider [data-thumb="value"]');
	await expect.poll(() => thumb()?.getAttribute('aria-valuemax') ?? thumb()?.max).toBe('20');
	const container = containerOf(host.querySelector('se-field')!);

	thumb()!.focus();
	await userEvent.keyboard('{ArrowRight}{ArrowRight}');
	await expect.poll(() => container.getSnapshot().values.age).toBe(12);
	await userEvent.fill(host.querySelector<HTMLInputElement>('input[name="animal"]')!, 'cat');

	await expect.poll(() => thumb()?.getAttribute('aria-valuemax') ?? thumb()?.max).toBe('30');
	await new Promise((resolve) => setTimeout(resolve, 100));
	expect(container.getSnapshot().values.age).toBe(12);
	submit(host);
	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', age: 12 });
});
