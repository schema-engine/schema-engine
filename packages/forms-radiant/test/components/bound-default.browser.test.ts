import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import * as z from 'zod/mini';
import { createRoot } from '@ecopages/jsx/client';
import { jsx } from '@ecopages/jsx/jsx-runtime';
import {
	BaseFieldSchema,
	defineDerivation,
	defineInput,
	type DerivedResult,
	createFormEngine,
} from '@schema-engine/forms';
import { FormController } from '@/adapters/radiant/controller';
import { FieldGroup } from '@/elements/field-group';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRegistrations } from '@/registrations';
import { BareControlsRecipe } from '@/recipes';

afterEach(() => document.body.replaceChildren());

const yearsLeft = defineDerivation({
	$type: 'years-left',
	metadata: { name: 'Years left' },
	schema: z.strictObject({}),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	derive: ({ inputs }) => Math.max(0, 65 - inputs.age),
});

const releases: Array<() => void> = [];
const nickname = defineDerivation({
	$type: 'nickname',
	metadata: { name: 'Nickname' },
	schema: z.strictObject({}),
	input: z.strictObject({ name: z.string().check(z.minLength(1)) }),
	output: z.string(),
	async: true,
	derive: ({ inputs }) =>
		new Promise<string>((resolve) => {
			releases.push(() => resolve(inputs.name.slice(0, 3)));
		}),
});

const slowYears = defineDerivation({
	$type: 'slow-years',
	metadata: { name: 'Slow years' },
	schema: z.strictObject({}),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	async: true,
	derive: ({ inputs }) =>
		new Promise<number>((resolve) => {
			releases.push(() => resolve(65 - inputs.age));
		}),
});

/** A widget that says what became of its bound default, which the form holds as its value. */
const suggested = defineInput({
	$type: 'suggested',
	metadata: { name: 'Suggested', category: 'input' },
	schema: z.extend(BaseFieldSchema, { $type: z.literal('suggested') }),
	value: () => z.string(),
	render: (config) => {
		const { derived, defaultValue } = config as typeof config & { derived?: { defaultValue?: DerivedResult } };
		return FieldGroup({
			config,
			children: [
				jsx('output', {
					'data-testid': `state-${config.name}`,
					children: `${'disabled' in config && config.disabled === true},${'required' in config && config.required === true}`,
				}),
				jsx('input', {
					id: config.id ?? config.name,
					name: config.name,
					value: typeof defaultValue === 'string' ? defaultValue : '',
					'data-rui-control': '',
				}),
				jsx('small', {
					'data-testid': `status-${config.name}`,
					children: derived?.defaultValue?.status ?? 'none',
				}),
			],
		});
	},
});

const engine = createFormEngine({
	elements: [...schemaFormRegistrations, suggested],
	recipes: [BareControlsRecipe],
	derivations: [yearsLeft, nickname, slowYears],
});

let formNumber = 0;

async function renderForm(elements: unknown[], defaults?: Record<string, unknown>, more: unknown[] = []) {
	formNumber += 1;
	releases.length = 0;
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({
		id: `bound-default-${formNumber}`,
		derivations: [
			{ $type: 'years-left', id: 'years', inputs: { age: 'age' } },
			{ $type: 'nickname', id: 'nick', inputs: { name: 'name' } },
			{ $type: 'slow-years', id: 'slow', inputs: { age: 'age' } },
		],
		steps: [{ id: 'main', title: 'Main', elements }, ...more],
	});
	const submitted: unknown[] = [];
	createRoot(host).render(
		FormRenderer({
			config,
			engine,
			defaultValues: defaults,
			onSubmit: (values) => void submitted.push(values),
		}),
	);
	await expect.poll(() => host.querySelector('rui-form')).not.toBeNull();
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeDefined();
	const control = async (name: string) => {
		await expect.poll(() => host.querySelector(`input[name="${name}"]`)).not.toBeNull();
		return host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
	};
	const type = async (name: string, text: string) => {
		const input = await control(name);
		await userEvent.clear(input);
		if (text) await userEvent.type(input, text);
		await userEvent.tab();
	};
	const send = () => userEvent.click(host.querySelector<HTMLElement>('button[type="submit"]')!);
	const dirty = () => form.container!.getSnapshot().dirty;
	const release = () => releases.splice(0).forEach((done) => done());
	return { host, form, control, type, send, submitted, dirty, release };
}

const age = { $type: 'number', id: 'age', name: 'age', label: 'Age' };
const years = { $type: 'number', id: 'years', name: 'years', label: 'Years left', defaultValue: { $from: 'years' } };
const name = { $type: 'input', id: 'name', name: 'name', label: 'Name' };
const nick = { $type: 'input', id: 'nick', name: 'nick', label: 'Nickname', defaultValue: { $from: 'nick' } };
const submit = { $type: 'submit', id: 'send', label: 'Send' };

describe('a field whose default a derivation answers', () => {
	test('shows the answer until the user edits it, and reset brings the latest one back', async () => {
		const { form, control, type, dirty } = await renderForm([age, years, submit]);
		const field = await control('years');
		expect(field.value).toBe('');
		await type('age', '40');
		await expect.poll(() => field.value).toBe('25');
		expect(dirty().years).toBeUndefined();
		await type('years', '7');
		expect(dirty().years).toBe(true);
		await type('age', '50');
		expect(field.value).toBe('7');
		form.container!.reset();
		await expect.poll(() => field.value).toBe('');
		await type('age', '30');
		await expect.poll(() => field.value).toBe('35');
		expect(dirty().years).toBeUndefined();
	});

	test('starts with the answer over the default values, and submits a read-only one', async () => {
		const { control, send, submitted } = await renderForm([age, { ...years, readOnly: true }, submit], {
			age: 40,
		});
		const field = await control('years');
		await expect.poll(() => field.value).toBe('25');
		await send();
		await expect.poll(() => submitted).toEqual([{ age: 40, years: 25 }]);
	});

	test('takes an asynchronous answer, and a submit waits for it without making the empty field edited', async () => {
		const { control, type, send, submitted, dirty, release } = await renderForm([name, nick, submit]);
		await type('name', 'Augusta');
		await send();
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(submitted).toEqual([]);
		expect(dirty().nick).toBeUndefined();
		await expect
			.poll(() => {
				release();
				return submitted;
			})
			.toEqual([{ name: 'Augusta', nick: 'Aug' }]);
		expect((await control('nick')).value).toBe('Aug');
	});

	test.each([{ id: 'nick' }, {}])(
		'does not overwrite what the user is typing when the answer arrives, and tells a widget its status %j',
		async (identity) => {
			const { host, control, type, dirty, release } = await renderForm([
				name,
				{ $type: 'suggested', name: 'nick', label: 'Nickname', defaultValue: { $from: 'nick' }, ...identity },
			]);
			const status = () => host.querySelector('[data-testid="status-nick"]')?.textContent;
			await type('name', 'Augusta');
			await expect.poll(status).toBe('pending');
			const field = await control('nick');
			await userEvent.type(field, 'Gus');
			await expect
				.poll(() => {
					release();
					return status();
				})
				.toBe('ready');
			await new Promise((resolve) => setTimeout(resolve, 100));
			expect((await control('nick')).value).toBe('Gus');
			expect(dirty().nick).toBe(true);
		},
	);

	const suggestedNick = (label: string) => ({
		$type: 'suggested',
		name: 'nick',
		label,
		defaultValue: { $from: 'nick' },
	});

	test.each([
		{ layout: 'in two steps', first: [suggestedNick('First')], second: [suggestedNick('Second')] },
		{
			layout: 'in one step and one in another',
			first: [suggestedNick('First'), suggestedNick('Again')],
			second: [suggestedNick('Second')],
		},
	])('tells each widget at one path without ids its status, $layout', async ({ first, second }) => {
		const { host, type, release } = await renderForm([name, ...first], undefined, [
			{ id: 'two', title: 'Two', elements: second },
		]);
		const statuses = () => [...host.querySelectorAll('[data-testid="status-nick"]')].map((one) => one.textContent);
		const all = (status: string) => [...first, ...second].map(() => status);
		await type('name', 'Augusta');
		await expect.poll(statuses).toEqual(all('pending'));
		await expect
			.poll(() => {
				release();
				return statuses();
			})
			.toEqual(all('ready'));
		expect(
			[...host.querySelectorAll('label[for="nick"]')].map((label) => label.textContent?.replace('*', '').trim()),
		).toEqual([...first, ...second].map((widget) => widget.label));
	});

	test('does not overwrite a number the user is typing when the answer arrives', async () => {
		const { form, control, type, dirty, release } = await renderForm(
			[age, { ...years, defaultValue: { $from: 'slow' } }],
			{ age: 40 },
		);
		const field = await control('years');
		await expect.poll(() => releases.length).toBeGreaterThan(0);
		await userEvent.type(field, '7');
		release();
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect((await control('years')).value).toBe('7');
		await userEvent.tab();
		expect((await control('years')).value).toBe('7');
		expect(dirty().years).toBe(true);
		form.container!.reset();
		await expect.poll(async () => (await control('years')).value).toBe('25');
		await type('age', '50');
		await expect.poll(() => releases.length).toBeGreaterThan(0);
	});

	test('keeps a read-only field on the latest answer, whatever the user types into it', async () => {
		const { control, type, send, submitted, dirty } = await renderForm([age, { ...years, readOnly: true }, submit]);
		await type('age', '40');
		const field = await control('years');
		await expect.poll(() => field.value).toBe('25');
		expect(field.readOnly).toBe(true);
		await userEvent.type(field, '9', { skipClick: false });
		await userEvent.tab();
		expect((await control('years')).value).toBe('25');
		await type('age', '30');
		await expect.poll(async () => (await control('years')).value).toBe('35');
		await type('age', '');
		await expect.poll(async () => (await control('years')).value).toBe('');
		await type('age', '50');
		await expect.poll(async () => (await control('years')).value).toBe('15');
		expect(dirty().years).toBeUndefined();
		await send();
		await expect.poll(() => submitted).toEqual([{ age: 50, years: 15 }]);
	});

	test('keeps what the field holds in a widget that renders again for each status of its default', async () => {
		const { host, control, type, release } = await renderForm(
			[
				name,
				{ $type: 'suggested', id: 'nick', name: 'nick', label: 'Nickname', defaultValue: { $from: 'nick' } },
			],
			{ name: 'Augusta' },
		);
		const status = () => host.querySelector('[data-testid="status-nick"]')?.textContent;
		const value = async () => (await control('nick')).value;
		const settle = async () => {
			await expect
				.poll(() => {
					release();
					return status();
				})
				.toBe('ready');
			await new Promise((resolve) => setTimeout(resolve, 100));
		};
		await settle();
		expect(await value()).toBe('Aug');
		const rename = async (text: string) => userEvent.fill(await control('name'), text);
		await rename('Bertha');
		await expect.poll(status).toBe('pending');
		expect(await value()).toBe('Aug');
		await settle();
		expect(await value()).toBe('Ber');
		await type('nick', 'Gus');
		await rename('Carla');
		await settle();
		expect(await value()).toBe('Gus');
	});
});

describe('a bound default inside a fieldset that passes its state down', () => {
	const pick = { $type: 'suggested', id: 'pick', name: 'pick', label: 'Pick', defaultValue: { $from: 'nick' } };
	const locked = [{ $type: 'disable', field: 'name', operator: 'equals', value: 'Augusta' }];
	const demanded = [{ $type: 'require', field: 'name', operator: 'equals', value: 'Augusta' }];
	const boxed = (extra: Record<string, unknown>) => [
		name,
		{ $type: 'fieldSet', id: 'box', name: 'box', legend: 'Box', elements: [pick], ...extra },
	];

	test.each([
		['disabled', { disabled: true }, true],
		['disabled by a constraint', { constraints: locked }, true],
		['required by a constraint', { constraints: demanded }, false],
	])('says what became of its answer in one that is %s', async (_, state, disabled) => {
		const { host, control, release } = await renderForm(boxed(state), { name: 'Augusta' });
		await control('box.pick');
		const input = () => host.querySelector<HTMLInputElement>('input[name="box.pick"]')!;
		const status = () => host.querySelector('[data-testid="status-box.pick"]')!.textContent;

		await expect
			.poll(() => {
				release();
				return status();
			})
			.toBe('ready');

		await expect.poll(() => input().value).toBe('Aug');
		expect(input().disabled).toBe(disabled);
	});

	test('is usable once the constraint that disabled its fieldset clears, after its answer rendered it again', async () => {
		const { host, type, release } = await renderForm(boxed({ constraints: locked }), { name: 'Augusta' });
		const input = () => host.querySelector<HTMLInputElement>('input[name="box.pick"]');
		await expect
			.poll(() => {
				release();
				return input()?.value;
			})
			.toBe('Aug');
		expect(input()!.disabled).toBe(true);

		await type('name', 'Grace');

		await expect.poll(() => input()!.disabled).toBe(false);
		await expect
			.poll(() => {
				release();
				return input()!.value;
			})
			.toBe('Gra');
		expect(input()!.disabled).toBe(false);
	});
});

describe('a bound field a constraint disables or requires when it is first rendered', () => {
	const pick = { $type: 'suggested', id: 'pick', name: 'pick', label: 'Pick', defaultValue: { $from: 'nick' } };
	const boxed = (elements: object, extra: Record<string, unknown>) => ({
		$type: 'fieldSet',
		id: 'box',
		name: 'box',
		legend: 'Box',
		elements: [elements],
		...extra,
	});
	const when = ($type: string) => [{ $type, field: 'name', operator: 'equals', value: 'Augusta' }];

	test.each([
		['disabled on itself', 'pick', { ...pick, constraints: when('disable') }, 'true,false'],
		['disabled on its fieldset', 'box.pick', boxed(pick, { constraints: when('disable') }), 'true,false'],
		['required on itself', 'pick', { ...pick, constraints: when('require') }, 'false,true'],
		['required on its fieldset', 'box.pick', boxed(pick, { constraints: when('require') }), 'false,true'],
	])('is released when the constraint clears, %s', async (_, path, element, atFirst) => {
		const { host, control, type, release } = await renderForm([name, element], { name: 'Augusta' });
		const input = () => control(path);
		const state = () => host.querySelector(`[data-testid="state-${path}"]`)!.textContent;
		const marked = () =>
			!host.querySelector<HTMLElement>(`se-field:has([name="${path}"]) [data-se-required-marker]`)!.hidden;
		const answered = async (value: string) =>
			expect
				.poll(async () => {
					release();
					return (await input()).value;
				})
				.toBe(value);
		await answered('Aug');
		expect(state()).toBe(atFirst);

		await type('name', 'Grace');

		await answered('Gra');
		expect((await input()).disabled).toBe(false);
		expect(state()).toBe('false,false');
		expect(marked()).toBe(false);
	});
});

test('a bound number field disabled when it is first rendered is released, as its control gets its name last', async () => {
	const constraints = [{ $type: 'disable', field: 'name', operator: 'equals', value: 'Augusta' }];
	const { control, type } = await renderForm([age, name, { ...years, constraints }], { name: 'Augusta', age: 40 });
	const field = () => control('years');
	await expect.poll(async () => (await field()).value).toBe('25');
	expect((await field()).disabled).toBe(true);

	await type('name', 'Grace');

	await expect.poll(async () => (await field()).disabled).toBe(false);
});
