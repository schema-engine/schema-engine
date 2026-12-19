import { afterEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { registerFormAgentTool, type FormAgentToolResult } from '@/agent-tool';
import { createFormRuntime } from '@/runtime';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import type { FormEngineRuntime } from '@/engine/form-engine';
import type { FormIssueFormatter } from '@/state-container/types';
import type { JSONSchemaObject } from '@/lib/standard-json-schema';
import { choiceElements, choiceEngine, choiceForm, controlledBreeds } from '../bindable/options';

const text = defineInput({
	$type: 'text',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('text') }),
	metadata: { name: 'Text', category: 'input' },
	value: () => z.string(),
	render: () => null,
});

const stars = defineInput({
	$type: 'stars',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('stars') }),
	metadata: { name: 'Stars', category: 'input' },
	value: () => z.number().check(z.int(), z.gte(1), z.lte(5)),
	render: () => null,
});

const rows = defineInput({
	childPaths: [{ keys: ['elements'], list: true }],
	$type: 'rows',
	containerKind: 'array',
	schema: z.extend(BaseFieldSchema, {
		$type: z.literal('rows'),
		elements: z.array(z.looseObject({ $type: z.string() })),
	}),
	metadata: { name: 'Rows', category: 'input' },
	render: () => null,
});

const formatIssue = vi.fn(
	(issue: { type: string; params?: Record<string, unknown> }, field: { path: string }) =>
		`${field.path} says ${issue.type}`,
);
const engine = createFormEngine({ elements: [text, stars, rows], formatIssue });

type Tool = {
	name: string;
	description: string;
	inputSchema: JSONSchemaObject;
	execute(input: unknown, options: { signal: AbortSignal }): Promise<FormAgentToolResult>;
};

function stubModelContext() {
	const registered: Array<{ tool: Tool; signal: AbortSignal }> = [];
	const registerTool = vi.fn(async (tool: Tool, { signal }: { signal: AbortSignal }) => {
		registered.push({ tool, signal });
	});
	vi.stubGlobal('document', { modelContext: { registerTool } });
	return { registered, registerTool };
}

afterEach(() => {
	vi.unstubAllGlobals();
	formatIssue.mockClear();
});

const reviewForm = {
	id: 'review',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'text',
					name: 'name',
					label: 'Name',
					description: 'Who is reviewing',
					rules: [{ $type: 'required' }],
				},
				{ $type: 'stars', name: 'rating', label: 'Rating' },
				{
					$type: 'rows',
					name: 'tags',
					label: 'Tags',
					elements: [{ $type: 'text', name: 'tag' }],
				},
			],
		},
	],
};

function setup(
	options: {
		autoSubmit?: boolean;
		form?: Record<string, unknown>;
		formatIssue?: FormIssueFormatter;
		engine?: FormEngineRuntime;
	} = {},
) {
	const stub = stubModelContext();
	const usedEngine = options.engine ?? engine;
	const config = usedEngine.validateForm(options.form ?? reviewForm);
	const onSubmit = vi.fn();
	const runtime = createFormRuntime({ engine: usedEngine, config, host: { focus: vi.fn() }, onSubmit });
	const unmount = runtime.mount();
	const unregister = registerFormAgentTool(runtime, {
		name: 'submit_review',
		description: 'Send a review',
		autoSubmit: options.autoSubmit,
		formatIssue: options.formatIssue,
	});
	const { tool, signal } = stub.registered[0]!;
	const run = (input: unknown, abort = new AbortController()) => tool.execute(input, { signal: abort.signal });
	return { runtime, onSubmit, unmount, unregister, tool, signal, run, ...stub };
}

const said = (result: FormAgentToolResult) => result.content[0].text;

describe('registerFormAgentTool over read-only fields', () => {
	const form = {
		id: 'quote',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'text', name: 'name', label: 'Name', rules: [{ $type: 'required' }] },
					{ $type: 'text', name: 'code', label: 'Code', readOnly: true, defaultValue: 'A1' },
					{
						$type: 'rows',
						name: 'locked',
						readOnly: true,
						elements: [{ $type: 'text', name: 'tag' }],
					},
					{
						$type: 'rows',
						name: 'lines',
						defaultValue: [{ item: 'pen', price: '2' }],
						elements: [
							{ $type: 'text', name: 'item' },
							{ $type: 'text', name: 'price', readOnly: true },
						],
					},
				],
			},
		],
	};

	test('says so in the schema it registers', () => {
		const { tool } = setup({ form });

		expect(tool.inputSchema.properties.code.readOnly).toBe(true);
		expect(tool.inputSchema.properties.locked.readOnly).toBe(true);
		expect(JSON.stringify(tool.inputSchema.properties.lines)).toContain('"readOnly":true');
		expect(tool.inputSchema.properties.name.readOnly).toBeUndefined();
	});

	const lines = (run: ReturnType<typeof setup>, rows: unknown[]) => {
		run.runtime.container.fieldArray('lines').replace(rows);
		return async (input: unknown[]) => {
			await run.run({ lines: input });
			return run.runtime.container.getValue('lines');
		};
	};
	const pen = { item: 'pen', price: '2' };
	const ink = { item: 'ink', price: '3' };

	test('keeps each with its row when rows are removed, added and reordered', async () => {
		const write = lines(setup({ form }), [pen, ink]);

		expect(await write([{ item: 'ink' }, { item: 'pad', price: '9' }, { item: 'pen' }])).toEqual([
			ink,
			{ item: 'pad', price: '' },
			pen,
		]);
		expect(await write([{ item: 'pen' }])).toEqual([pen]);
	});

	test('gives a row it cannot tell from another no value of either', async () => {
		const dear = { item: 'pen', price: '5' };
		const write = lines(setup({ form }), [pen, dear]);

		expect(await write([{ item: 'pen' }, { item: 'pen' }])).toEqual([pen, dear]);
		expect(await write([{ item: 'pen' }])).toEqual([{ item: 'pen', price: '' }]);
	});

	test('gives rows that hold the same read-only values any of them', async () => {
		const write = lines(setup({ form }), [pen, pen]);

		expect(await write([{ item: 'pen' }])).toEqual([pen]);
	});

	test('starts a row it does not know from the defaults of its read-only fields', async () => {
		const priced = {
			id: 'priced',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{
							$type: 'rows',
							name: 'lines',
							elements: [
								{ $type: 'text', name: 'item' },
								{ $type: 'text', name: 'price', readOnly: true, defaultValue: '1' },
							],
						},
					],
				},
			],
		};
		const write = lines(setup({ form: priced }), [pen]);

		expect(await write([{ item: 'pad' }, { item: 'pen' }])).toEqual([{ item: 'pad', price: '1' }, pen]);
	});

	test('are all put back when a call is cancelled while it submits', async () => {
		const { run, runtime } = setup({ form, autoSubmit: true });
		const abort = new AbortController();
		runtime.container.setValue('name', 'Grace');

		const pending = run({ name: '', lines: [] }, abort);
		abort.abort();
		const result = await pending;

		expect(said(result)).toContain('put back');
		expect(runtime.container.getValue('lines')).toEqual([pen]);
	});

	test('writes none of them, in a list too, and leaves them clean', async () => {
		const { run, runtime } = setup({ form });
		const locked = runtime.container.getValue('locked');

		await run({
			name: 'Ada',
			code: 'B2',
			locked: ['x'],
			lines: [
				{ item: 'ink', price: '9' },
				{ item: 'pad', price: '9' },
			],
		});

		expect(runtime.container.getValue('name')).toBe('Ada');
		expect(runtime.container.getValue('code')).toBe('A1');
		expect(runtime.container.getValue('locked')).toEqual(locked);
		expect(runtime.container.getValue('lines')).toEqual([
			{ item: 'ink', price: '' },
			{ item: 'pad', price: '' },
		]);
		expect(runtime.container.getSnapshot().dirty.code).toBeUndefined();
	});
});

describe('registerFormAgentTool', () => {
	test('registers the submission schema with the labels and help text of the fields as descriptions', () => {
		const { tool, registerTool } = setup();

		expect(registerTool).toHaveBeenCalledOnce();
		expect(tool.name).toBe('submit_review');
		expect(tool.description).toBe('Send a review');
		expect(tool.inputSchema).toEqual(
			expect.objectContaining({ type: 'object', required: ['name'], additionalProperties: false }),
		);
		expect(tool.inputSchema.properties.name.description).toBe('Name: Who is reviewing');
		expect(tool.inputSchema.properties.rating.description).toBe('Rating');
		expect(tool.inputSchema.properties.tags.description).toBe('Tags');
	});

	test('shows a field whose options are bound to a derivation with its type and no enum, and takes any value of that type', async () => {
		const { tool, run, runtime } = setup({
			engine: choiceEngine,
			form: choiceForm([
				{ $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } },
				{
					$type: 'select',
					name: 'size',
					label: 'Size',
					options: [
						{ value: 'big', label: 'Big' },
						{ value: 'small', label: 'Small' },
					],
				},
			]),
		});

		expect(JSON.stringify(tool.inputSchema.properties.breed)).toContain('"type":["string","number"]');
		expect(tool.inputSchema.properties.breed.description).toBe('Breed');
		expect(JSON.stringify(tool.inputSchema.properties.breed)).not.toContain('enum');
		expect(JSON.stringify(tool.inputSchema.properties.size)).toContain('enum');
		expect(said(await run({ animal: 'dog', breed: 'lab' }))).toContain('waits for the user');
		expect(runtime.container.getValue('breed')).toBe('lab');
		expect(said(await run({ breed: { not: 'a breed' } }))).toContain('breed');
	});

	test('execute with valid input submits through the runtime and calls onSubmit once with the typed values', async () => {
		const { run, onSubmit } = setup({ autoSubmit: true });

		const result = await run({ name: 'Ada', rating: 4, tags: ['a', 'b'] });

		expect(said(result)).toBe('The form was submitted.');
		expect(onSubmit).toHaveBeenCalledOnce();
		expect(onSubmit.mock.calls[0]![0]).toEqual({ name: 'Ada', rating: 4, tags: ['a', 'b'] });
	});

	test('execute with invalid input returns the issues as the form words them and does not call onSubmit', async () => {
		const { run, onSubmit } = setup({ autoSubmit: true });

		const result = await run({ rating: 4 });

		expect(said(result)).toContain('The form was not submitted');
		expect(said(result)).toContain('- name: name says required');
		expect(formatIssue).toHaveBeenCalled();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('an issue nothing words is reported by its type and params, so the agent can still act on it', async () => {
		const plain = createFormEngine({ elements: [text] });
		const { run } = setup({
			autoSubmit: true,
			engine: plain,
			form: {
				id: 'short',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [{ $type: 'text', name: 'name', rules: [{ $type: 'minLength', value: 3 }] }],
					},
				],
			},
		});

		const result = await run({ name: 'Al' });

		expect(said(result)).toContain('- name: minLength {"minLength":3}');
	});

	test("the formatIssue option words the issues in place of the engine's formatter", async () => {
		const own: FormIssueFormatter = (issue, { path }) => `own ${path}: ${issue.type}`;
		const { run } = setup({ autoSubmit: true, formatIssue: own });

		const result = await run({ rating: 4 });

		expect(said(result)).toContain('- name: own name: required');
		expect(formatIssue).not.toHaveBeenCalled();
	});

	test('a call aborted while it submits leaves a list the user never had as it was', async () => {
		const { run, runtime } = setup({ autoSubmit: true });
		const abort = new AbortController();

		const pending = run({ name: '', tags: ['new'] }, abort);
		abort.abort();
		await pending;

		expect(runtime.container.getValue('tags')).toBeUndefined();
	});

	test('input of the wrong type is refused before anything is written', async () => {
		const { run, runtime, onSubmit } = setup({ autoSubmit: true });

		const result = await run({ name: 'Ada', rating: 'five' });

		expect(said(result)).toContain('nothing was filled in');
		expect(said(result)).toContain('rating');
		expect(runtime.container.getValue('name')).toBeUndefined();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('a refused value inside a row is reported at its row, by the dotted path the form knows it by', async () => {
		const { run } = setup();

		const result = await run({ name: 'Ada', tags: ['a', 5] });

		expect(said(result).split('\n').slice(1)).toEqual(['- tags.1: Invalid input']);
	});

	test('fills the form as one change, and a cancelled call takes it back as one', async () => {
		const { run, runtime } = setup({ autoSubmit: true });
		const seen: unknown[] = [runtime.container.getSnapshot().values];
		runtime.container.subscribe(() => {
			const { values } = runtime.container.getSnapshot();
			if (seen.at(-1) !== values) seen.push(values);
		});
		const abort = new AbortController();

		const pending = run({ name: 'Ada', rating: 3, tags: ['new'] }, abort);
		abort.abort();
		await pending;

		expect(seen).toHaveLength(3);
		expect(seen[1]).toEqual({ name: 'Ada', rating: 3, tags: ['new'] });
	});

	test('autoSubmit defaults to false: the form is filled and waits for the user', async () => {
		const { run, runtime, onSubmit } = setup();

		const result = await run({ name: 'Ada', rating: 2 });

		expect(said(result)).toContain('waits for the user');
		expect(runtime.container.getValue('name')).toBe('Ada');
		expect(runtime.container.getValue('rating')).toBe(2);
		expect(runtime.getSnapshot().submission.submitCount).toBe(0);
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('cleanup unregisters the tool by aborting the registration signal, and does so once', () => {
		const { unregister, signal } = setup();
		expect(signal.aborted).toBe(false);

		unregister();
		expect(signal.aborted).toBe(true);
		expect(() => unregister()).not.toThrow();
	});

	test('a call aborted before it writes leaves the form as the user had it', async () => {
		const { run, runtime, onSubmit } = setup({ autoSubmit: true });
		runtime.container.setValue('name', 'Grace');
		const abort = new AbortController();
		abort.abort();

		const result = await run({ name: 'Ada' }, abort);

		expect(said(result)).toContain('cancelled');
		expect(runtime.container.getValue('name')).toBe('Grace');
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('a call aborted before the form is submitted submits nothing', async () => {
		const { run, onSubmit } = setup({ autoSubmit: true });
		const abort = new AbortController();

		const pending = run({ name: 'Ada', rating: 3 }, abort);
		abort.abort();

		expect(said(await pending)).toContain('put back');
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('a call aborted while an async rule of the form runs submits nothing', async () => {
		let answer!: () => void;
		const fetch = vi.fn(
			() =>
				new Promise<Response>((resolve) => {
					answer = () => resolve(new Response(JSON.stringify({ valid: true })));
				}),
		);
		const rules = [{ $type: 'async', url: '/api/check', disableCache: true }];
		const { run, runtime, onSubmit } = setup({
			autoSubmit: true,
			engine: createFormEngine({ elements: [text], fetch }),
			form: {
				id: 'handle',
				steps: [
					{ id: 'main', title: 'Main', elements: [{ $type: 'text', name: 'handle', label: 'H', rules }] },
				],
			},
		});
		const abort = new AbortController();

		const pending = run({ handle: 'ada' }, abort);
		await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
		abort.abort();
		answer();

		expect(said(await pending)).toContain('put back');
		expect(onSubmit).not.toHaveBeenCalled();
		expect(runtime.getSnapshot().submission.status).toBe('idle');
	});

	test('a call aborted as its submission starts gives that submission up', async () => {
		const { run, runtime, onSubmit } = setup({ autoSubmit: true });
		const abort = new AbortController();
		runtime.subscribe(() => {
			if (runtime.getSnapshot().submission.status === 'validating') abort.abort();
		});

		expect(said(await run({ name: 'Ada', rating: 3 }, abort))).toContain('put back');
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('a call cancelled while its submit waits for bound options ends at once', async () => {
		const breeds = controlledBreeds('tool-breeds');
		const engine = createFormEngine({ elements: choiceElements, derivations: [breeds.registration] });
		const breed = { $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } };
		const { run, runtime, onSubmit } = setup({
			autoSubmit: true,
			engine,
			form: choiceForm([breed], { derivations: [breeds.entry] }),
		});
		const abort = new AbortController();
		const ended = vi.fn();

		void run({ animal: 'dog', breed: 'pug' }, abort).then(ended);
		await vi.waitFor(() => expect(breeds.calls).toHaveLength(1));
		expect(ended).not.toHaveBeenCalled();
		abort.abort();

		await vi.waitFor(() => expect(ended).toHaveBeenCalled());
		expect(said(ended.mock.calls[0]![0])).toContain('put back');
		breeds.calls[0]!.resolve();
		expect(onSubmit).not.toHaveBeenCalled();
		expect(runtime.container.getSnapshot()).toMatchObject({ errors: {}, validating: {} });
	});

	test('a call cancelled while an async rule runs does not then wait for bound options', async () => {
		const answers: Array<() => void> = [];
		const fetch = vi.fn(
			() =>
				new Promise<Response>((resolve) => {
					answers.push(() => resolve(new Response(JSON.stringify({ valid: true }))));
				}),
		);
		const breeds = controlledBreeds('tool-breeds-ruled');
		const engine = createFormEngine({ elements: choiceElements, derivations: [breeds.registration], fetch });
		const rules = [{ $type: 'async', url: '/api/check', disableCache: true }];
		const breed = { $type: 'select', id: 'breed', name: 'breed', label: 'B', options: { $from: 'breeds' }, rules };
		const { run, onSubmit } = setup({
			autoSubmit: true,
			engine,
			form: choiceForm([breed], { derivations: [breeds.entry] }),
		});
		const abort = new AbortController();
		const ended = vi.fn();

		void run({ animal: 'dog', breed: 'pug' }, abort).then(ended);
		await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
		abort.abort();
		for (const answer of answers) answer();

		await vi.waitFor(() => expect(ended).toHaveBeenCalled());
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('a cancelled call leaves a field check of the form waiting for bound options', async () => {
		const breeds = controlledBreeds('tool-breeds-checked');
		const engine = createFormEngine({ elements: choiceElements, derivations: [breeds.registration] });
		const breed = { $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } };
		const { run, runtime } = setup({
			autoSubmit: true,
			engine,
			form: choiceForm([breed], { derivations: [breeds.entry] }),
		});
		const abort = new AbortController();
		runtime.container.setValues({ animal: 'dog', breed: 'pug' });

		const pending = run({ animal: 'dog', breed: 'pug' }, abort);
		await vi.waitFor(() => expect(breeds.calls).toHaveLength(1));
		const checked = runtime.container.checkValidity(['breed']);
		await new Promise((resolve) => setTimeout(resolve, 0));
		abort.abort();
		await pending;
		breeds.calls[0]!.resolve();

		expect(await checked).toBe(true);
	});

	test('a cancelled call leaves a check of what the user writes meanwhile waiting', async () => {
		const breeds = controlledBreeds('tool-breeds-typed');
		const engine = createFormEngine({ elements: choiceElements, derivations: [breeds.registration] });
		const choice = (name: string) => ({
			$type: 'select',
			id: name,
			name,
			label: name,
			options: { $from: 'breeds' },
		});
		const { run, runtime } = setup({
			autoSubmit: true,
			engine,
			form: choiceForm([choice('breed'), choice('second')], {
				derivations: [breeds.entry],
				validationMode: 'onChange',
			}),
		});
		const abort = new AbortController();
		runtime.container.setValue('animal', 'dog');

		const pending = run({ animal: 'dog', breed: 'pug' }, abort);
		await vi.waitFor(() => expect(breeds.calls).toHaveLength(1));
		runtime.container.setValue('second', 'none-of-them');
		await new Promise((resolve) => setTimeout(resolve, 0));
		abort.abort();
		await pending;
		breeds.calls[0]!.resolve();

		await vi.waitFor(() => expect(runtime.container.getSnapshot().errors).toHaveProperty('second'));
	});

	test('a call aborted as it writes does not start a submission', async () => {
		const { run, runtime, onSubmit } = setup({ autoSubmit: true });
		const abort = new AbortController();
		const stop = runtime.container.subscribe(() => abort.abort());
		const statuses: string[] = [];
		runtime.subscribe(() => statuses.push(runtime.getSnapshot().submission.status));

		expect(said(await run({ name: 'Ada', rating: 3 }, abort))).toContain('put back');
		stop();
		expect(statuses).not.toContain('validating');
		expect(onSubmit).not.toHaveBeenCalled();
		expect(runtime.getSnapshot().submission.submitCount).toBe(0);
	});

	test('a call aborted once the form is being submitted reports that it was, and leaves the submission to its end', async () => {
		const { run, runtime, onSubmit } = setup({ autoSubmit: true });
		const abort = new AbortController();
		let answer!: () => void;
		onSubmit.mockImplementation(
			() =>
				new Promise<void>((resolve) => {
					answer = resolve;
					abort.abort();
				}),
		);

		const pending = run({ name: 'Ada', rating: 3 }, abort);
		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
		expect(runtime.getSnapshot().submission.status).toBe('submitting');
		expect(await runtime.submit()).toBe('busy');
		answer();

		expect(said(await pending)).toBe('The form was submitted.');
		expect(runtime.container.getValue('name')).toBe('Ada');
	});

	/**
	 * A form whose `handle` a rule checks, answering only once the call is cancelled, so the test acts while the call is
	 * being checked.
	 */
	function heldForm() {
		const answers: Array<() => void> = [];
		const fetch = vi.fn(
			() =>
				new Promise<Response>((resolve) => {
					answers.push(() => resolve(new Response(JSON.stringify({ valid: true }))));
				}),
		);
		const rules = [{ $type: 'async', url: '/api/check', disableCache: true }];
		const elements = [
			{ $type: 'text', name: 'handle', label: 'Handle', rules },
			{ $type: 'text', name: 'note', label: 'Note' },
			{ $type: 'rows', name: 'tags', label: 'Tags', elements: [{ $type: 'text', name: 'tag' }] },
		];
		const form = setup({
			autoSubmit: true,
			engine: createFormEngine({ elements: [text, rows], fetch }),
			form: { id: 'held', steps: [{ id: 'main', title: 'Main', elements }] },
		});
		const cancelled = async (input: unknown, meanwhile: () => void) => {
			const abort = new AbortController();
			const pending = form.run(input, abort);
			await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
			meanwhile();
			abort.abort();
			answers.forEach((answer) => answer());
			return said(await pending);
		};
		return { ...form, cancelled };
	}

	test('a cancelled call leaves what the user changed while it was checked', async () => {
		const { runtime, cancelled } = heldForm();
		const { container } = runtime;

		await cancelled({ handle: 'ada', note: 'hi', tags: ['a'] }, () => {
			container.setValue('note', 'mine');
			container.fieldArray('tags').append('b');
		});

		expect([container.getValue('handle'), container.getValue('note'), container.getValue('tags')]).toEqual([
			undefined,
			'mine',
			['a', 'b'],
		]);
	});

	test('a cancelled call takes nothing back from a form reset while it was checked', async () => {
		const { runtime, cancelled } = heldForm();
		runtime.container.setValue('note', 'typed');

		await cancelled({ handle: 'ada', note: 'hi' }, () => runtime.container.reset());

		expect(runtime.container.getValue('note')).toBeUndefined();
	});

	test('a cancelled call leaves rows the user made anew, though they read as the ones it wrote', async () => {
		const { runtime, cancelled } = heldForm();
		const { container } = runtime;
		container.fieldArray('tags').replace(['mine']);

		await cancelled({ handle: 'ada', tags: ['a'] }, () => {
			container.fieldArray('tags').remove(0);
			container.fieldArray('tags').append('a');
		});

		expect(container.getValue('tags')).toEqual(['a']);
	});

	test('a cancelled call ends at once, and moves the form nowhere after the user has moved on', async () => {
		let answer: (() => void) | undefined;
		const passed = () => new Response(JSON.stringify({ valid: true }));
		const fetch = vi.fn(() =>
			answer
				? Promise.resolve(passed())
				: new Promise<Response>((resolve) => {
						answer = () => resolve(passed());
					}),
		);
		const rules = [{ $type: 'async', url: '/api/check', disableCache: true }];
		const step = (id: string, field: Record<string, unknown>) => ({ id, title: id, elements: [field] });
		const { run, runtime } = setup({
			autoSubmit: true,
			engine: createFormEngine({ elements: [text], fetch }),
			form: {
				id: 'three',
				steps: [
					step('one', { $type: 'text', name: 'name', label: 'Name' }),
					step('two', { $type: 'text', name: 'handle', label: 'Handle', rules }),
					step('three', { $type: 'text', name: 'note', label: 'Note' }),
				],
			},
		});
		const abort = new AbortController();
		const ended = vi.fn();
		void run({ name: 'Ada', handle: 'ada' }, abort).then(ended);
		await vi.waitFor(() => expect(fetch).toHaveBeenCalled());

		abort.abort();
		await vi.waitFor(() => expect(ended).toHaveBeenCalled());
		expect(runtime.getSnapshot().current).toBe('one');
		runtime.container.setValue('name', 'Grace');
		await runtime.next();
		runtime.container.setValue('handle', 'mine');
		await runtime.next();
		expect(runtime.getSnapshot().current).toBe('three');
		answer!();
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(runtime.getSnapshot().current).toBe('three');
	});

	test('a cancelled call ends without waiting for the actions its way back starts', async () => {
		const fetch = vi.fn(() => new Promise<Response>(() => {}));
		const rules = [{ $type: 'async', url: '/api/check', disableCache: true }];
		const stuck = {
			$type: 'stuck',
			schema: z.object({}),
			metadata: { name: 'Stuck' },
			execute: vi.fn(() => new Promise<{ success: boolean }>(() => {})),
		};
		const leave = [{ id: 'stuck', $type: 'stuck', triggers: ['step_leave'] }];
		const { run, runtime } = setup({
			autoSubmit: true,
			engine: createFormEngine({ elements: [text], actions: [stuck], fetch }),
			form: {
				id: 'leaving',
				steps: [
					{ id: 'one', title: 'One', elements: [{ $type: 'text', name: 'name', label: 'Name' }] },
					{
						id: 'two',
						title: 'Two',
						actions: leave,
						elements: [{ $type: 'text', name: 'handle', label: 'Handle', rules }],
					},
				],
			},
		});
		const abort = new AbortController();
		const ended = vi.fn();
		void run({ name: 'Ada', handle: 'ada' }, abort).then(ended);
		await vi.waitFor(() => expect(fetch).toHaveBeenCalled());

		abort.abort();

		await vi.waitFor(() => expect(ended).toHaveBeenCalled());
		expect(said(ended.mock.calls[0]![0])).toContain('put back');
		expect(stuck.execute).toHaveBeenCalled();
		expect(runtime.container.getValue('name')).toBeUndefined();
	});

	test('a call aborted once onSubmit started puts nothing back, though onSubmit rejects', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { run, runtime, onSubmit } = setup({ autoSubmit: true });
		const abort = new AbortController();
		onSubmit.mockImplementation(async (_values, { setServerErrors }) => {
			abort.abort();
			setServerErrors({ name: { type: 'taken' } });
			throw new Error('rejected');
		});

		const result = said(await run({ name: 'Ada', rating: 3 }, abort));

		expect(result).toContain('name says taken');
		expect(runtime.container.getValue('name')).toBe('Ada');
		expect(Object.keys(runtime.container.getSnapshot().errors)).toEqual(['name']);
	});

	test('a call aborted once onSubmit started puts nothing back, though the form is unmounted meanwhile', async () => {
		const { run, runtime, onSubmit, unmount } = setup({ autoSubmit: true });
		const abort = new AbortController();
		onSubmit.mockImplementation(() => {
			unmount();
			abort.abort();
		});

		await run({ name: 'Ada', rating: 3 }, abort);

		expect(onSubmit).toHaveBeenCalledOnce();
		expect([runtime.container.getValue('name'), runtime.container.getValue('rating')]).toEqual(['Ada', 3]);
	});

	test('a call aborted while it submits puts back the values the user had', async () => {
		const { run, runtime, onSubmit } = setup({ autoSubmit: true });
		runtime.container.setValue('name', 'Grace');
		runtime.container.fieldArray('tags').replace(['mine']);
		const abort = new AbortController();

		const pending = run({ name: '', rating: 3, tags: [] }, abort);
		abort.abort();
		const result = await pending;

		expect(said(result)).toContain('put back');
		expect(runtime.container.getValue('name')).toBe('Grace');
		expect(runtime.container.getValue('rating')).toBeUndefined();
		expect(runtime.container.getValue('tags')).toEqual(['mine']);
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('a wizard is filled across the steps the answers make active, and a skipped step is not submitted', async () => {
		const wizard = {
			id: 'wizard',
			steps: [
				{
					id: 'contact',
					title: 'Contact',
					elements: [
						{ $type: 'text', name: 'email', label: 'Email', rules: [{ $type: 'required' }] },
						{ $type: 'text', name: 'hasCompany' },
					],
				},
				{
					id: 'company',
					title: 'Company',
					constraints: [{ field: 'hasCompany', operator: 'equals', value: 'yes', $type: 'show' }],
					elements: [{ $type: 'text', name: 'companyName', rules: [{ $type: 'required' }] }],
				},
				{
					id: 'address',
					title: 'Address',
					elements: [{ $type: 'text', name: 'street', rules: [{ $type: 'required' }] }],
				},
			],
		};
		const wizardEngine = createFormEngine({
			elements: [text],
			recipes: [
				{
					$type: 'bare',
					kind: 'wizard',
					slots: ['actions'],
					schema: z.looseObject({ $type: z.literal('bare') }),
					metadata: { name: 'Bare' },
					render: () => null,
				} as const,
			],
			defaultWizardRecipe: 'bare',
		});
		const stub = stubModelContext();
		const config = wizardEngine.validateForm(wizard);
		const onSubmit = vi.fn();
		const runtime = createFormRuntime({ engine: wizardEngine, config, host: { focus: vi.fn() }, onSubmit });
		runtime.mount();
		registerFormAgentTool(runtime, {
			name: 'wizard',
			description: 'Fill the wizard',
			autoSubmit: true,
		});
		const { tool } = stub.registered[0]!;
		const abort = new AbortController();

		const skipped = await tool.execute(
			{ email: 'a@b.c', hasCompany: 'no', companyName: 'Acme', street: 'Main' },
			{ signal: abort.signal },
		);
		expect(said(skipped)).toBe('The form was submitted.');
		expect(onSubmit.mock.calls[0]![0]).toEqual({ email: 'a@b.c', hasCompany: 'no', street: 'Main' });
		expect(runtime.getSnapshot().steps.find((step) => step.id === 'company')?.skipped).toBe(true);

		runtime.container.reset();
		const shown = await tool.execute(
			{ email: 'a@b.c', hasCompany: 'yes', street: 'Main' },
			{ signal: abort.signal },
		);
		expect(said(shown)).toContain('- companyName:');
		expect(runtime.getSnapshot().current).toBe('company');
		expect(onSubmit).toHaveBeenCalledOnce();
	});
});

describe('without WebMCP', () => {
	const setupBare = () => {
		const config = engine.validateForm(reviewForm);
		const runtime = createFormRuntime({ engine, config, host: { focus: vi.fn() } });
		return () => registerFormAgentTool(runtime, { name: 'x', description: 'x' });
	};

	test('does nothing and does not throw on the server', () => {
		const register = setupBare();
		vi.stubGlobal('document', undefined);
		expect(typeof register()).toBe('function');
		expect(() => register()()).not.toThrow();
	});

	test('does nothing and does not throw where document.modelContext is missing', () => {
		const register = setupBare();
		vi.stubGlobal('document', {});
		expect(() => register()()).not.toThrow();
	});
});
