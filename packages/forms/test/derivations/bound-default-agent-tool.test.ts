import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { registerFormAgentTool, type FormAgentToolResult } from '@/agent-tool';
import { age } from './document-engine';
import { prefilled, startAsyncBound, startBound } from './bound-default-fixtures';
import { flush } from './async-fixtures';

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

const note = { $type: 'input', name: 'note', label: 'Note', rules: [{ $type: 'required' }] };
type AsyncForm = ReturnType<typeof startAsyncBound>;

/** The tool an agent is given over `runtime`, with what it says for each call. */
function agentTool(runtime: ReturnType<typeof startBound>['runtime']) {
	let execute!: (input: unknown, options: { signal: AbortSignal }) => Promise<FormAgentToolResult>;
	vi.stubGlobal('document', {
		modelContext: {
			registerTool: async (tool: { execute: typeof execute }) => {
				execute = tool.execute;
			},
		},
	});
	registerFormAgentTool(runtime, { name: 'quote', description: 'Ask for a quote', autoSubmit: true });
	const abort = new AbortController();
	const call = (input: unknown) => execute(input, { signal: abort.signal }).then((result) => result.content[0].text);
	return { call, abort };
}

/** A required field whose rule asks a server, which answers only when the test says so: a call stays in its checks. */
function heldCheck() {
	const answers: Array<() => void> = [];
	vi.spyOn(globalThis, 'fetch').mockImplementation(
		() =>
			new Promise<Response>((resolve) => {
				answers.push(() => resolve(new Response(JSON.stringify({ valid: true }))));
			}),
	);
	const checked = {
		$type: 'input',
		name: 'note',
		rules: [{ $type: 'async', url: '/api/check', disableCache: true }],
	};
	return { checked, answers };
}

test('a cancelled agent call leaves a field that followed its derivation following it', async () => {
	const form = startBound({ elements: [age, prefilled(), note], defaults: { age: 40 } });
	const { call, abort } = agentTool(form.runtime);

	const pending = call({ age: 45, years: 7, note: '' });
	abort.abort();
	await pending;

	expect([form.value('age'), form.value('years')]).toEqual([40, 25]);
	expect(form.runtime.container.getSnapshot().dirty).toEqual({});
	form.set('age', 50);
	expect(form.value('years')).toBe(15);
});

test('a cancelled agent call leaves the users field theirs, though its value is the suggestion on the way back', async () => {
	const form = startBound({ elements: [age, prefilled(), note], defaults: { age: 40 } });
	form.set('years', 20);
	const { call, abort } = agentTool(form.runtime);

	const pending = call({ age: 45, years: 10, note: '' });
	abort.abort();
	await pending;

	expect([form.value('age'), form.value('years')]).toEqual([40, 20]);
	form.set('age', 50);
	expect(form.value('years')).toBe(20);
});

test.each([
	['its submit', [{ id: 'one', title: 'One', elements: [age, prefilled(), note] }]],
	[
		'a step',
		[
			{ id: 'one', title: 'One', elements: [age, prefilled()] },
			{ id: 'two', title: 'Two', elements: [note] },
		],
	],
])('a call cancelled while %s waits for a default ends at once and submits nothing', async (_, steps) => {
	const form = startAsyncBound({ steps, wizard: true });
	const { call, abort } = agentTool(form.runtime);
	const said = vi.fn();

	void call({ age: 40, note: 'x' }).then(said);
	await flush();
	expect(form.calls).toHaveLength(1);
	abort.abort();
	await flush();

	expect(said).toHaveBeenCalledWith(expect.stringContaining('put back'));
	expect(form.runtime.getSnapshot()).toMatchObject({
		current: 'one',
		navigating: false,
		submission: { status: 'idle' },
	});
	form.calls[0]!.resolve(25);
	await flush();
	expect(form.onSubmit).not.toHaveBeenCalled();
	expect(form.runtime.getSnapshot().current).toBe('one');
	expect(form.runtime.container.getSnapshot().errors).toEqual({});
});

const twoSteps = [
	{ id: 'one', title: 'One', elements: [age, prefilled()] },
	{ id: 'two', title: 'Two', elements: [note] },
];

test.each([
	['is still waiting', () => startAsyncBound({ steps: twoSteps, wizard: true })],
	['has nothing to wait for', () => ({ ...startBound({ steps: twoSteps, wizard: true }), calls: [] })],
])('a cancelled call leaves alone a Next of the user that %s', async (_, start) => {
	const form = start();
	const { call, abort } = agentTool(form.runtime);

	const moving = form.runtime.next();
	const pending = call({ note: 'x' });
	abort.abort();
	await pending;
	form.calls[0]?.resolve(25);
	await flush();

	expect(await moving).toBe('moved');
	expect(form.runtime.getSnapshot().current).toBe('two');
});

test('a cancelled call never moves the user forward, which would check their steps again', async () => {
	const first = { $type: 'input', name: 'first', label: 'First', rules: [{ $type: 'required' }] };
	const form = startBound({
		steps: [
			{ id: 'one', title: 'One', elements: [first] },
			{ id: 'two', title: 'Two', elements: [note] },
		],
		derivations: [],
		defaults: { first: 'a' },
		wizard: true,
	});
	expect(await form.runtime.next()).toBe('moved');
	const { call, abort } = agentTool(form.runtime);
	form.runtime.subscribe(() => {
		if (form.runtime.getSnapshot().current === 'one') abort.abort();
	});

	await call({ first: '', note: 'x' });

	expect(form.value('first')).toBe('a');
	expect(form.runtime.getSnapshot()).toMatchObject({ current: 'one', navigating: false });
});

test('a cancelled call checks no step of the form while it goes back', async () => {
	const form = startAsyncBound({ steps: twoSteps, defaults: { age: 40 }, wizard: true });
	await flush();
	form.calls[0]!.resolve(25);
	await flush();
	expect(await form.runtime.next()).toBe('moved');
	expect(await form.runtime.back()).toBe('moved');
	form.set('age', 50);
	const { call, abort } = agentTool(form.runtime);
	const said = vi.fn();

	void call({ note: 'x' }).then(said);
	await flush();
	expect(said).not.toHaveBeenCalled();
	abort.abort();
	await flush();

	expect(said).toHaveBeenCalledWith(expect.stringContaining('put back'));
	expect(form.runtime.getSnapshot()).toMatchObject({ current: 'one', navigating: false });
});

test('a cancelled call gives a field that followed its derivation the default of now', async () => {
	const form = startBound({ elements: [age, prefilled(), note], defaults: { age: 40 } });
	const { call, abort } = agentTool(form.runtime);

	const pending = call({ years: 10, note: '' });
	form.set('age', 45);
	abort.abort();
	await pending;

	expect(form.value('years')).toBe(20);
	expect(form.dirty('years')).toBe(false);
});

test.each([
	['is on its way', async () => {}],
	[
		'failed',
		async (form: AsyncForm) => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			form.calls[2]!.reject(new Error('down'));
			await flush();
		},
	],
])('a cancelled call gives a field that followed the default it has while the next one %s', async (_, settle) => {
	const { checked, answers } = heldCheck();
	const form = startAsyncBound({ elements: [age, prefilled(), checked], defaults: { age: 40 } });
	await flush();
	form.calls[0]!.resolve(25);
	await flush();
	const { call, abort } = agentTool(form.runtime);

	const pending = call({ years: 10, note: 'x' });
	await flush();
	form.set('age', 45);
	await flush();
	form.calls[1]!.resolve(20);
	await flush();
	form.set('age', 50);
	await flush();
	await settle(form);
	abort.abort();
	for (const answer of answers) answer();
	await pending;

	expect([form.value('years'), form.dirty('years')]).toEqual([20, false]);
});

test('a cancelled call leaves the user a field they changed while it was checked', async () => {
	const { checked, answers } = heldCheck();
	const form = startBound({ elements: [age, prefilled(), checked], defaults: { age: 40 } });
	const { call, abort } = agentTool(form.runtime);

	const pending = call({ age: 45, years: 7, note: 'x' });
	await flush();
	form.set('years', 9);
	abort.abort();
	for (const answer of answers) answer();
	await pending;

	expect([form.value('age'), form.value('years'), form.runtime.container.getSnapshot().owned]).toEqual([
		40,
		9,
		['years'],
	]);
});

const validated = (form: AsyncForm) => form.runtime.container.validate(['years']).then(({ outcome }) => outcome);

test.each([
	['the check of a field', (form: AsyncForm) => form.runtime.container.checkValidity(['years']), undefined, true],
	['the validate the app makes during it', validated, undefined, 'passed'],
	['a check made before it', undefined, validated, 'passed'],
])('a cancelled call leaves %s waiting', async (_, during, earlier, answer) => {
	const form = startAsyncBound({ elements: [age, prefilled(), note], defaults: { age: 40 } });
	const { call, abort } = agentTool(form.runtime);
	const before = earlier?.(form);

	const pending = call({ note: 'x' });
	const checked = during?.(form);
	abort.abort();
	await pending;
	await flush();
	form.calls[0]!.resolve(25);
	await flush();

	expect(await (checked ?? before)).toBe(answer);
});

test('a cancelled call goes back to the step the user had, and leaves alone what they start on the way', async () => {
	const last = { $type: 'input', name: 'last', label: 'Last' };
	const form = startBound({
		steps: [
			{ id: 'one', title: 'One', elements: [note] },
			{ id: 'two', title: 'Two', elements: [last] },
			{ id: 'three', title: 'Three', elements: [age, prefilled()] },
		],
		defaults: { age: 40 },
		wizard: true,
	});
	const { call, abort } = agentTool(form.runtime);
	let theirs: Promise<string> | undefined;
	form.runtime.subscribe(() => {
		const { current, navigating } = form.runtime.getSnapshot();
		if (theirs || current !== 'two' || navigating) return;
		theirs = form.runtime.next();
		abort.abort();
	});

	await call({ note: 'x', last: 'y' });

	expect(await theirs).toBe('moved');
	expect(form.runtime.getSnapshot().current).toBe('three');
});

test('a cancelled call goes back to the step the user had', async () => {
	const form = startBound({
		steps: [
			{ id: 'one', title: 'One', elements: [note] },
			{ id: 'two', title: 'Two', elements: [age, prefilled()] },
		],
		defaults: { age: 40 },
		wizard: true,
	});
	const { call, abort } = agentTool(form.runtime);
	form.runtime.subscribe(() => {
		if (form.runtime.getSnapshot().current === 'two') abort.abort();
	});

	await call({ note: 'x' });

	expect(form.value('note')).toBeUndefined();
	expect(form.runtime.getSnapshot().current).toBe('one');
});

test('a call cancelled while a rule runs does not then wait for a default asked meanwhile', async () => {
	const { checked, answers } = heldCheck();
	const form = startAsyncBound({ elements: [age, prefilled(), checked], defaults: { age: 40 } });
	await flush();
	form.calls[0]!.resolve(25);
	await flush();
	const { call, abort } = agentTool(form.runtime);
	const said = vi.fn();

	void call({ note: 'x' }).then(said);
	await flush();
	expect(answers.length).toBeGreaterThan(0);
	abort.abort();
	form.set('age', 50);
	await flush();
	for (const answer of answers) answer();
	await flush();

	expect(said).toHaveBeenCalledWith(expect.stringContaining('put back'));
	expect(form.onSubmit).not.toHaveBeenCalled();
});
