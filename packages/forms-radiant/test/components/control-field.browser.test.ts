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
import { findFieldControl, readControlValue, registerFieldControl } from '@ecopages/radiant-ui/form';
import { FormRenderer } from '@schema-engine/forms-radiant';
import { defineControlField } from '@schema-engine/forms-radiant/primitives';
import { defineDerivation } from '@schema-engine/forms';
import { acmeElements, createAcmeEngine, rendered } from '../support/acme-controls';
import { containerOf, fieldOf } from './mount-field';

afterEach(() => {
	document.body.replaceChildren();
	for (const name of Object.keys(rendered)) delete rendered[name];
});

const engine = createAcmeEngine();

interface MountOptions {
	defaultValues?: Record<string, unknown>;
	from?: ReturnType<typeof createAcmeEngine>;
	derivations?: readonly Record<string, unknown>[];
}

async function mount(elements: readonly Record<string, unknown>[], options: MountOptions = {}) {
	const { from = engine, defaultValues, derivations } = options;
	const config = from.validateForm({
		id: 'acme',
		...(derivations && { derivations }),
		steps: [{ id: 'main', title: 'Main', elements: [...elements, { $type: 'submit', label: 'Send' }] }],
	});
	const host = document.createElement('div');
	document.body.append(host);
	const onSubmit = vi.fn();
	createRoot(host).render(FormRenderer({ config, engine: from, onSubmit, defaultValues }));
	await expect.poll(() => host.querySelector('se-field')).toBeTruthy();
	const first = host.querySelector<HTMLElement>('se-field')!;
	await expect.poll(() => containerOf(first)).toBeTruthy();
	const container = containerOf(first);
	return { host, container, onSubmit, values: () => container.getSnapshot().values };
}

const part = (host: HTMLElement, name: string, selector: string) =>
	fieldOf(host, name).querySelector<HTMLElement>(selector)!;
const inputPart = (host: HTMLElement, name: string, selector: string) =>
	fieldOf(host, name).querySelector<HTMLInputElement>(selector)!;

/**
 * Picks the option in a select or combobox and leaves its popup closed and off screen.
 *
 * @remarks
 * A closing popup stays on screen for its exit transition, and `userEvent` names the element it is given by role and
 * position among those on screen. Another field's option of the same name, located meanwhile, is then looked for as the
 * second of two, which it no longer is once this popup is gone: the click waits until the test times out.
 */
async function choose(host: HTMLElement, name: string, value: number) {
	const option = `[role="option"][data-value="${value}"]`;
	await userEvent.click(part(host, name, '[data-select-trigger], [data-combobox-trigger]'));
	await userEvent.click(part(host, name, option));
	if (fieldOf(host, name).querySelector('[aria-expanded="true"]')) await userEvent.keyboard('{Escape}');
	await expect.poll(() => part(host, name, option)?.checkVisibility()).toBeFalsy();
}

const check = (host: HTMLElement, name: string, value: number) =>
	userEvent.click(part(host, name, `label:has(input[value="${value}"])`));

/** The input and change events a tag announces on itself, with the value it holds at each. */
function announced(host: HTMLElement, tag: string) {
	const events: Array<[string, unknown]> = [];
	for (const type of ['input', 'change']) {
		host.addEventListener(type, (event) => {
			const { target } = event;
			if (target instanceof Element && target.localName === tag) {
				events.push([type, Reflect.get(target, 'value')]);
			}
		});
	}
	return events;
}

const clickSubmit = (host: HTMLElement) => host.querySelector<HTMLElement>('[type="submit"]')!.click();

describe('a tag of its own around a Radiant UI control', () => {
	test('writes the number each option declares, one value or a list of them, and submits them', async () => {
		const { host, values, onSubmit } = await mount(acmeElements);

		await choose(host, 'one', 2);
		await choose(host, 'many', 1);
		await choose(host, 'many', 3);
		await choose(host, 'team', 3);
		await check(host, 'channel', 2);
		await check(host, 'topics', 1);
		await check(host, 'topics', 2);
		part(host, 'volume', '[data-thumb="value"]').focus();
		// A thumb the form has written nothing into rests at `max`.
		await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');

		await expect.poll(values).toEqual({ one: 2, many: [1, 3], team: 3, channel: 2, topics: [1, 2], volume: 8 });
		clickSubmit(host);
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({
			one: 2,
			many: [1, 3],
			team: 3,
			channel: 2,
			topics: [1, 2],
			volume: 8,
		});
	});

	test.each([
		['acme-radio', 'channel', 2, 2],
		['acme-checks', 'topics', 2, [2]],
	])('%s hears its member inputs and announces the change from itself', async (tag, name, option, value) => {
		const { host, values } = await mount(acmeElements);
		const events = announced(host, tag);

		await check(host, name, option);

		await expect.poll(() => values()[name]).toEqual(value);
		expect(events).toEqual([
			['input', value],
			['change', value],
		]);
	});

	test('shows a chip for each choice of a multiple select', async () => {
		const { host } = await mount(acmeElements, { defaultValues: { many: [1, 3] } });

		await expect
			.poll(() =>
				Array.from(fieldOf(host, 'many').querySelectorAll('[data-tag]'), (tag) => tag.textContent?.trim()),
			)
			.toEqual(['One', 'Three']);
	});

	test('a slider thumb that holds nothing is undefined to the tag, the empty value to the form', async () => {
		const { host, values, onSubmit } = await mount([acmeElements[5]], { defaultValues: { volume: 4 } });
		await expect.poll(() => values().volume).toBe(4);

		const control = part(host, 'volume', 'rui-slider') as HTMLElement & { value: number[] };
		control.value = [];
		control.dispatchEvent(new Event('change', { bubbles: true }));

		// `rui-form` writes `undefined` as `''`, the empty value of every control, the built-in slider's too.
		await expect.poll(() => values().volume).toBe('');
		expect(Reflect.get(part(host, 'volume', 'acme-slider'), 'value')).toBeUndefined();
		clickSubmit(host);
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ volume: '' });
	});

	test('the text typed into a combobox is not its value', async () => {
		const { host, values } = await mount(acmeElements, { defaultValues: { team: 2 } });
		const input = inputPart(host, 'team', '[data-combobox-input]');
		await expect.poll(() => input.value).toBe('Two');
		const events = announced(host, 'acme-combobox');

		await userEvent.fill(input, 'Thr');

		await expect.poll(() => part(host, 'team', '[role="option"][data-value="3"]').checkVisibility()).toBe(true);
		expect(values().team).toBe(2);
		expect(events).toEqual([]);
	});

	test('gives each render the name, the state and what its control holds', async () => {
		await mount(acmeElements, {
			defaultValues: { one: 1, many: [2], team: 3, channel: 1, topics: [1], volume: 4 },
		});
		const options = [
			{ value: '1', label: 'One' },
			{ value: '2', label: 'Two' },
			{ value: '3', label: 'Three' },
		].map((option) => expect.objectContaining(option));

		await expect
			.poll(() => rendered.one)
			.toEqual({
				name: 'one',
				disabled: false,
				value: ['1'],
				options,
				selectionMode: 'single',
				placeholder: '',
			});
		expect(rendered.many).toEqual({
			name: 'many',
			disabled: false,
			value: ['2'],
			options,
			selectionMode: 'multiple',
			placeholder: '',
		});
		expect(rendered.team).toEqual({
			name: 'team',
			disabled: false,
			value: ['3'],
			options,
			selectionMode: 'single',
			placeholder: '',
			readOnly: false,
			selectedLabel: 'Three',
		});
		expect(rendered.channel).toEqual({ name: 'channel', disabled: false, value: '1', options });
		expect(rendered.topics).toEqual({
			name: 'topics',
			disabled: false,
			value: ['1'],
			options,
			orientation: 'vertical',
		});
		expect(rendered.volume).toEqual({
			name: 'volume',
			disabled: false,
			value: [4],
			min: 0,
			max: 10,
			step: 1,
			orientation: 'horizontal',
			readOnly: false,
		});
	});

	test('paints the label onto the part its control names, and lays the tag out as a block', async () => {
		const { host } = await mount(acmeElements);
		const targets: Array<[string, string, string]> = [
			['one', 'acme-select', '[data-select-trigger]'],
			['team', 'acme-combobox', '[data-combobox-input]'],
			['channel', 'acme-radio', '[data-radio-group-root]'],
			['topics', 'acme-checks', '[data-checkbox-group-root]'],
			['volume', 'acme-slider', '[data-thumb="value"]'],
		];

		for (const [name, tag, selector] of targets) {
			const label = fieldOf(host, name).querySelector('label, [data-rui-field-label]')!;
			await expect.poll(() => part(host, name, selector).getAttribute('aria-labelledby')).toBe(label.id);
			expect(getComputedStyle(part(host, name, tag)).display).toBe('block');
		}
	});

	test('a disabled element disables the control', async () => {
		const { host } = await mount(acmeElements.map((element) => ({ ...element, disabled: true })));

		await expect.poll(() => rendered.one?.disabled).toBe(true);
		for (const name of ['one', 'team', 'channel', 'topics', 'volume']) {
			expect(rendered[name]?.disabled, name).toBe(true);
		}
		expect(inputPart(host, 'team', '[data-combobox-input]').disabled).toBe(true);
		await expect
			.poll(() =>
				Array.from(
					fieldOf(host, 'channel').querySelectorAll<HTMLInputElement>('input'),
					(input) => input.disabled,
				),
			)
			.toEqual([true, true, true]);
	});

	test('a disable constraint reaches the render and is lifted again', async () => {
		const { container } = await mount([
			{ $type: 'checkbox', id: 'locked', name: 'locked', label: 'Locked' },
			{
				...acmeElements[0],
				constraints: [{ $type: 'disable', field: 'locked', operator: 'equals', value: true }],
			},
		]);
		await expect.poll(() => rendered.one?.disabled).toBe(false);

		container.setValue('locked', true);
		await expect.poll(() => rendered.one?.disabled).toBe(true);
		container.setValue('locked', false);
		await expect.poll(() => rendered.one?.disabled).toBe(false);
	});

	test('a read-only field keeps the value the visitor tries to change', async () => {
		const { host, values } = await mount(
			acmeElements.map((element) => ({ ...element, readOnly: true })),
			{ defaultValues: { one: 1, many: [1], team: 1, channel: 1, topics: [1], volume: 4 } },
		);
		await expect.poll(() => rendered.volume).toMatchObject({ readOnly: true });
		await expect.poll(() => part(host, 'one', '[data-select-trigger]').getAttribute('aria-readonly')).toBe('true');

		await choose(host, 'one', 2);
		await check(host, 'channel', 2);
		await check(host, 'topics', 2);
		part(host, 'volume', '[data-thumb="value"]').focus();
		await userEvent.keyboard('{ArrowRight}');
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(values()).toEqual({ one: 1, many: [1], team: 1, channel: 1, topics: [1], volume: 4 });
		await expect.poll(() => part(host, 'one', '[data-select-value]').textContent?.trim()).toBe('One');
	});

	test('a reset writes the start values back into every control', async () => {
		const start = { one: 1, many: [1], team: 1, channel: 1, topics: [1], volume: 4 };
		const { host, container, values } = await mount(acmeElements, { defaultValues: start });
		await choose(host, 'one', 2);
		await check(host, 'channel', 2);
		await expect.poll(values).toMatchObject({ one: 2, channel: 2 });

		container.reset();

		await expect.poll(values).toEqual(start);
		await expect.poll(() => part(host, 'one', '[data-select-value]').textContent?.trim()).toBe('One');
		await expect.poll(() => inputPart(host, 'channel', 'input:checked').value).toBe('1');
		expect(rendered.channel).toMatchObject({ value: '1' });
	});
});

const BREEDS = {
	dog: [
		{ value: 1, label: 'Labrador' },
		{ value: 2, label: 'Pug' },
	],
	cat: [
		{ value: 3, label: 'Siamese' },
		{ value: 4, label: 'Persian' },
	],
};

const animalElement = { $type: 'input', id: 'animal', name: 'animal', label: 'Animal' };

const Breeds = {
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(z.strictObject({ value: z.number(), label: z.string() })),
};

const breedsNow = defineDerivation({
	$type: 'acme-breeds',
	metadata: { name: 'Breeds of an animal' },
	...Breeds,
	derive: ({ inputs }) => [...BREEDS[inputs.animal]],
});

/** The breeds of an animal, answered when the test says so. */
function slowBreeds() {
	const calls: Array<() => void> = [];
	const registration = defineDerivation({
		$type: 'acme-breeds',
		metadata: { name: 'Breeds from a server' },
		...Breeds,
		async: true,
		derive: ({ inputs }) =>
			new Promise<Array<{ value: number; label: string }>>((resolve) => {
				calls.push(() => resolve([...BREEDS[inputs.animal]]));
			}),
	});
	return { calls, registration };
}

const bound = { derivations: [{ $type: 'acme-breeds', id: 'breeds', inputs: { animal: 'animal' } }] };

const boundElement = ($type: string, extra: object = {}) => ({
	$type,
	id: 'breed',
	name: 'breed',
	label: 'Breed',
	options: { $from: 'breeds' },
	...extra,
});

function labels(): string[] {
	const props = rendered.breed;
	return props && 'options' in props ? props.options.map((option) => option.label) : [];
}

describe('a tag of its own with options bound to a derivation', () => {
	test.each(['select', 'combobox', 'radio', 'checkbox-group'])(
		'%s gives its render the options of each answer',
		async ($type) => {
			const { container } = await mount([animalElement, boundElement($type)], {
				from: createAcmeEngine([breedsNow]),
				defaultValues: { animal: 'dog' },
				...bound,
			});
			await expect.poll(labels).toEqual(['Labrador', 'Pug']);

			container.setValue('animal', 'cat');

			await expect.poll(labels).toEqual(['Siamese', 'Persian']);
		},
	);

	test('keeps a choice the old list lacks while the next one is coming, and drops it once it is ready', async () => {
		const { calls, registration } = slowBreeds();
		const { host, container, values } = await mount([animalElement, boundElement('select', { multiple: true })], {
			from: createAcmeEngine([registration]),
			defaultValues: { animal: 'dog', breed: [1] },
			...bound,
		});
		await expect.poll(() => calls.length).toBe(1);
		calls[0]!();
		await expect.poll(labels).toEqual(['Labrador', 'Pug']);

		container.setValue('animal', 'cat');
		await expect.poll(() => calls.length).toBe(2);
		await choose(host, 'breed', 2);
		await expect.poll(() => values().breed).toEqual([1, 2]);

		calls[1]!();
		await expect.poll(labels).toEqual(['Siamese', 'Persian']);
		await choose(host, 'breed', 3);
		await expect.poll(() => values().breed).toEqual([3]);
	});
});

const field = (tag: string) => {
	const element = document.createElement('div');
	element.append(document.createElement(tag));
	return element;
};

describe('the tag of a control field', () => {
	test('throws, naming the tag, when the tag is already defined, and leaves what the field reads of it alone', () => {
		customElements.define('acme-taken', class extends HTMLElement {});
		registerFieldControl('acme-taken', { read: () => 'its own', write: () => undefined });

		expect(() => defineControlField('acme-taken', { control: 'slider', render: () => null })).toThrow(
			/'acme-taken'/,
		);

		expect(readControlValue(findFieldControl(field('acme-taken'))!)).toBe('its own');
	});

	test('registers nothing for the tag it refuses', () => {
		customElements.define('acme-plain', class extends HTMLElement {});

		expect(() => defineControlField('acme-plain', { control: 'select', render: () => null })).toThrow();

		expect(findFieldControl(field('acme-plain'))).toBeNull();
	});

	test.each(['acme-select', 'se-field'] as const)('cannot become a field of another control: %s', (tag) => {
		expect(() => defineControlField(tag, { control: 'radio', render: () => null })).toThrow(tag);
	});

	test.each(['se-mine', 'rui-mine'] as const)('leaves the reserved prefix of %s to its library', (tag) => {
		expect(() => defineControlField(tag, { control: 'radio', render: () => null })).toThrow(`'${tag}'`);

		expect(customElements.get(tag)).toBeUndefined();
		expect(findFieldControl(field(tag))).toBeNull();
	});

	test.each(['acme-bad]', 'acme-Field', 'acme-v1.2', 'font-face'] as const)(
		'refuses %s before the field can look for it, so other lookups keep working',
		(tag) => {
			expect(() => defineControlField(tag, { control: 'radio', render: () => null })).toThrow(`'${tag}'`);

			expect(() => findFieldControl(field('div'))).not.toThrow();
			expect(findFieldControl(field('acme-field'))).toBeNull();
			expect(findFieldControl(field('font-face'))).toBeNull();
		},
	);
});
