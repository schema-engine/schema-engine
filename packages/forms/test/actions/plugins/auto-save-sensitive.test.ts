import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { autoSavePlugin, loadDraft, type AutoSaveStorage } from '@/actions/plugins/auto-save.plugin';
import { gtmPlugin } from '@/actions/plugins/gtm.plugin';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { ArrayElementContract, FieldSetContract, InputElementContract, InputFieldSchema } from '@/default-elements';
import * as z from 'zod/mini';

const memory = new Map<string, unknown>();
const storage: AutoSaveStorage = {
	save: (key, data) => void memory.set(key, structuredClone(data)),
	load: (key) => memory.get(key) ?? null,
	remove: (key) => void memory.delete(key),
};
const pushed: Array<Record<string, unknown>> = [];

const engine = createFormEngine({
	elements: [
		{ ...InputElementContract, render: () => null },
		{ ...FieldSetContract, render: () => null },
		{ ...ArrayElementContract, render: () => null },
		{
			...InputElementContract,
			$type: 'pin-input',
			schema: z.extend(InputFieldSchema, { $type: z.literal('pin-input') }),
			render: () => null,
		},
	],
	actions: [autoSavePlugin({ storage }), gtmPlugin({ tracker: { push: (_name, data) => void pushed.push(data) } })],
});

function setup(
	elements: readonly Record<string, unknown>[],
	defaults: Record<string, unknown>,
	action = {},
	steps: readonly Record<string, unknown>[] = [{ id: 'main', title: 'Main', elements }],
	trackedFields: boolean | string[] = true,
) {
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm({
			id: 'account',
			steps,
			actions: [
				{ $type: 'auto_save', id: 'draft', triggers: ['form_change'], ...action },
				{
					$type: 'gtm_event',
					id: 'track',
					eventName: 'sent',
					includeFormData: trackedFields,
					triggers: ['form_submit'],
				},
			],
		}),
		defaults,
		host: { focus: vi.fn(), sync: vi.fn() },
	});
	runtime.mount();
	return runtime;
}

const draftAfter = async (runtime: ReturnType<typeof setup>, name: string, value: unknown) => {
	runtime.container.setValue(name, value);
	await vi.advanceTimersByTimeAsync(10);
	return memory.get('autosave_account');
};

describe('auto_save and gtm_event leave out what the config marks as secret', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		memory.clear();
		pushed.length = 0;
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	test('a password input in a fieldset is not saved, its sibling is', async () => {
		const runtime = setup(
			[
				{
					$type: 'fieldSet',
					name: 'account',
					elements: [
						{ $type: 'input', name: 'email' },
						{ $type: 'input', name: 'password', inputType: 'password' },
					],
				},
			],
			{ account: { email: '', password: '' } },
		);
		expect(await draftAfter(runtime, 'account.password', 'hunter2')).toEqual({ account: { email: '' } });
		expect(await draftAfter(runtime, 'account.email', 'a@example.com')).toEqual({
			account: { email: 'a@example.com' },
		});
	});

	test('a password input under another name is not saved, and a name that only looks secret is', async () => {
		const runtime = setup(
			[
				{ $type: 'input', name: 'pin', inputType: 'password' },
				{ $type: 'input', name: 'tokenCount' },
			],
			{ pin: '', tokenCount: '' },
		);
		expect(await draftAfter(runtime, 'pin', '1234')).toEqual({ tokenCount: '' });
		expect(await draftAfter(runtime, 'tokenCount', '3')).toEqual({ tokenCount: '3' });
	});

	test('an element marked sensitive is not saved, whatever its type', async () => {
		const runtime = setup(
			[
				{ $type: 'input', name: 'iban', sensitive: true },
				{ $type: 'input', name: 'city' },
			],
			{ iban: '', city: '' },
		);
		expect(await draftAfter(runtime, 'iban', 'DE00')).toEqual({ city: '' });
	});

	test('a secret in the rows of an array is left out of every row', async () => {
		const runtime = setup(
			[
				{
					$type: 'arrayElements',
					name: 'logins',
					elements: [
						{ $type: 'input', name: 'site' },
						{ $type: 'input', name: 'secret', inputType: 'password' },
					],
				},
			],
			{ logins: [{ site: 'a', secret: 'x' }] },
		);
		expect(
			await draftAfter(runtime, 'logins', [
				{ site: 'a', secret: 'x' },
				{ site: 'b', secret: 'y' },
			]),
		).toEqual({ logins: [{ site: 'a' }, { site: 'b' }] });
	});

	test('an array of password inputs is left out whole', async () => {
		const runtime = setup(
			[
				{
					$type: 'arrayElements',
					name: 'pins',
					elements: [{ $type: 'input', name: 'pin', inputType: 'password' }],
				},
				{ $type: 'input', name: 'city' },
			],
			{ pins: ['1'], city: '' },
		);
		expect(await draftAfter(runtime, 'city', 'Rome')).toEqual({ city: 'Rome' });
	});

	test('includeSensitive keeps the secrets', async () => {
		const runtime = setup(
			[{ $type: 'input', name: 'pin', inputType: 'password' }],
			{ pin: '' },
			{
				includeSensitive: true,
			},
		);
		expect(await draftAfter(runtime, 'pin', '1234')).toEqual({ pin: '1234' });
	});

	test('a draft restores to the form without a secret, and the secret keeps its default', async () => {
		const elements = [
			{ $type: 'input', name: 'email' },
			{ $type: 'input', name: 'pin', inputType: 'password' },
		];
		const first = setup(elements, { email: '', pin: '' });
		await draftAfter(first, 'email', 'a@example.com');
		await draftAfter(first, 'pin', '1234');

		const draft = (await loadDraft(storage, 'autosave_account')) as Record<string, unknown>;
		const second = setup(elements, { email: '', pin: '', ...draft });

		expect(second.container.getValue('email')).toBe('a@example.com');
		expect(second.container.getValue('pin')).toBe('');
	});

	test('gtm_event with includeFormData sends no secret', async () => {
		const runtime = setup(
			[
				{ $type: 'input', name: 'email' },
				{ $type: 'input', name: 'pin', inputType: 'password' },
			],
			{ email: 'a@example.com', pin: '1234' },
		);
		await runtime.submit();
		expect(pushed[0]?.form_data).toEqual({ email: 'a@example.com' });
	});

	test('an input extended under another $type that keeps inputType is a secret too', async () => {
		const runtime = setup(
			[
				{ $type: 'pin-input', name: 'pin', inputType: 'password' },
				{ $type: 'input', name: 'city' },
			],
			{ pin: '', city: '' },
		);
		expect(await draftAfter(runtime, 'pin', '1234')).toEqual({ city: '' });
	});

	test('a path two steps hold is a secret when any of them marks it', async () => {
		const runtime = setup([], { pin: '', city: '' }, {}, [
			{ id: 'one', title: 'One', elements: [{ $type: 'input', name: 'pin', inputType: 'password' }] },
			{
				id: 'two',
				title: 'Two',
				elements: [
					{ $type: 'input', name: 'pin' },
					{ $type: 'input', name: 'city' },
				],
			},
		]);
		expect(await draftAfter(runtime, 'pin', '1234')).toEqual({ city: '' });
	});

	test('two groups of one name are secret when either marks it, or holds a secret', async () => {
		const marked = setup(
			[
				{ $type: 'fieldSet', name: 'account', sensitive: true, elements: [{ $type: 'input', name: 'a' }] },
				{ $type: 'fieldSet', name: 'account', elements: [{ $type: 'input', name: 'b' }] },
				{ $type: 'input', name: 'city' },
			],
			{ account: { a: '', b: '' }, city: '' },
		);
		expect(await draftAfter(marked, 'city', 'Rome')).toEqual({ city: 'Rome' });

		memory.clear();
		const holding = setup(
			[
				{
					$type: 'fieldSet',
					name: 'account',
					elements: [{ $type: 'input', name: 'pin', inputType: 'password' }],
				},
				{ $type: 'fieldSet', name: 'account', elements: [{ $type: 'input', name: 'b' }] },
			],
			{ account: { pin: '', b: '' } },
		);
		expect(await draftAfter(holding, 'account.pin', '1234')).toEqual({ account: { b: '' } });
	});

	test('a group marked sensitive is dropped whole, and so is a list', async () => {
		const runtime = setup(
			[
				{ $type: 'fieldSet', name: 'bank', sensitive: true, elements: [{ $type: 'input', name: 'iban' }] },
				{
					$type: 'arrayElements',
					name: 'cards',
					sensitive: true,
					elements: [{ $type: 'input', name: 'number' }],
				},
				{ $type: 'input', name: 'city' },
			],
			{ bank: { iban: '' }, cards: [{ number: '1' }], city: '' },
		);
		expect(await draftAfter(runtime, 'city', 'Rome')).toEqual({ city: 'Rome' });
	});

	test('one element with a dotted name is a secret at its path', async () => {
		const runtime = setup(
			[
				{ $type: 'input', name: 'account.password', inputType: 'password' },
				{ $type: 'input', name: 'account.email' },
			],
			{ account: { password: '', email: '' } },
		);
		expect(await draftAfter(runtime, 'account.password', 'hunter2')).toEqual({ account: { email: '' } });
	});

	test('gtm_event with a list of names sends the named fields that are not secret', async () => {
		const runtime = setup(
			[
				{ $type: 'input', name: 'email' },
				{ $type: 'input', name: 'pin', inputType: 'password' },
			],
			{ email: 'a@example.com', pin: '1234' },
			{},
			undefined,
			['email', 'pin'],
		);
		await runtime.submit();
		expect(pushed[0]?.form_data).toEqual({ email: 'a@example.com' });
	});
});
