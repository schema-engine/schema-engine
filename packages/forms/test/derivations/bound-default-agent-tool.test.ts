import { afterEach, expect, test, vi } from 'vitest';
import { registerFormAgentTool, type FormAgentToolResult } from '@/agent-tool';
import { age } from './document-engine';
import { prefilled, startBound } from './bound-default-fixtures';

afterEach(() => {
	vi.unstubAllGlobals();
});

test('a cancelled agent call leaves a field that followed its derivation following it', async () => {
	let execute!: (input: unknown, options: { signal: AbortSignal }) => Promise<FormAgentToolResult>;
	vi.stubGlobal('document', {
		modelContext: {
			registerTool: async (tool: { execute: typeof execute }) => {
				execute = tool.execute;
			},
		},
	});
	const form = startBound({
		elements: [age, prefilled(), { $type: 'input', name: 'note', label: 'Note', rules: [{ $type: 'required' }] }],
		defaults: { age: 40 },
	});
	registerFormAgentTool(form.runtime, { name: 'quote', description: 'Ask for a quote', autoSubmit: true });
	const abort = new AbortController();

	const pending = execute({ age: 45, years: 7, note: '' }, { signal: abort.signal });
	abort.abort();
	await pending;

	expect([form.value('age'), form.value('years')]).toEqual([40, 25]);
	form.set('age', 50);
	expect(form.value('years')).toBe(15);
});
