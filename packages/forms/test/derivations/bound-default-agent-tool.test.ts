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
	vi.unstubAllGlobals();
});

const note = { $type: 'input', name: 'note', label: 'Note', rules: [{ $type: 'required' }] };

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
	const form = startAsyncBound({ steps });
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
