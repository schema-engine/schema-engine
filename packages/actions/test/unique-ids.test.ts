import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createRegistry } from '@schema-engine/registry';
import { actionIdentities, ActionDispatcher, parseActions, type ParsedActionSequence } from '../src';
import type { ActionRegistration } from '../src/types';

const track: ActionRegistration = {
	$type: 'track',
	schema: z.object({ name: z.optional(z.string()) }),
	metadata: { name: 'Track', defaultTriggers: ['go'] },
	execute: () => ({ success: true }),
};

const registry = createRegistry('Action', [track]);

const entry = (id: string) => ({ id, $type: 'track' });

describe('parseActions: ids unique within the list', () => {
	test('a list parsed on its own refuses a repeated id, one of them inside a group', () => {
		const result = parseActions(registry, [entry('track'), [entry('other'), entry('track')]]);
		expect(result).toEqual({
			success: false,
			issues: [
				{
					code: 'registry/duplicate-identity',
					message: "Action id 'track' is already used at [0].id: it must be unique.",
					path: [1, 1, 'id'],
					received: 'track',
				},
			],
		});
	});

	test('a repeat inside one group is refused at the second member', () => {
		const result = parseActions(registry, [[entry('a'), entry('a')]]);
		expect(result.success || result.issues.map((issue) => issue.path)).toEqual([[0, 1, 'id']]);
	});

	test('distinct ids parse', () => {
		expect(parseActions(registry, [entry('a'), [entry('b'), entry('c')]]).success).toBe(true);
	});

	test('a disabled entry still holds its id', () => {
		const result = parseActions(registry, [{ ...entry('a'), enabled: false }, entry('a')]);
		expect(result.success).toBe(false);
	});

	test('a repeat is reported beside the issues of other entries, and a bad id is not a repeat', () => {
		const result = parseActions(registry, [
			entry('a'),
			{ id: '', $type: 'track' },
			{ id: '', $type: 'track' },
			entry('a'),
		]);
		expect(result.success || result.issues.map((issue) => [issue.code, issue.path])).toEqual([
			[undefined, [1, 'id']],
			[undefined, [2, 'id']],
			['registry/duplicate-identity', [3, 'id']],
		]);
	});

	test('refuses a repeat for a hand-written lookup like a registry', () => {
		const lookup = { get: (type: string) => (type === 'track' ? { schema: z.object({}) } : undefined) };
		const result = parseActions(lookup, [entry('a'), entry('a')]);
		expect(result.success || result.issues.map((issue) => issue.path)).toEqual([[1, 'id']]);
	});

	test('path puts the list inside a document, in the paths and in the message', () => {
		const result = parseActions(registry, [entry('a'), entry('a')], { path: ['steps', 1, 'actions'] });
		expect(result).toMatchObject({
			success: false,
			issues: [
				{
					message: "Action id 'a' is already used at steps[1].actions[0].id: it must be unique.",
					path: ['steps', 1, 'actions', 1, 'id'],
				},
			],
		});
	});

	test('scope counts ids of the entries that run beside the list, without checking them among themselves', () => {
		const scope = actionIdentities([entry('save'), entry('save')], ['actions']);
		const result = parseActions(registry, [entry('save'), entry('notify')], {
			path: ['steps', 0, 'actions'],
			scope,
		});
		expect(result).toMatchObject({
			success: false,
			issues: [
				{
					message: "Action id 'save' is already used at actions[0].id: it must be unique.",
					path: ['steps', 0, 'actions', 0, 'id'],
				},
			],
		});
	});
});

describe('actionIdentities', () => {
	test('reads the id of each entry and group member at its path, and skips what has no id text', () => {
		expect(
			actionIdentities([entry('a'), [entry('b'), { $type: 'track' }], { id: 5 }, null, entry('')], ['actions']),
		).toEqual([
			{ key: 'a', path: ['actions', 0, 'id'] },
			{ key: 'b', path: ['actions', 1, 0, 'id'] },
		]);
	});

	test('is empty for input that is not a list', () => {
		expect(actionIdentities('nope')).toEqual([]);
	});
});

describe('ActionDispatcher: an assembled sequence with a repeated id', () => {
	const options = { triggers: { go: z.object({ debounce: z.optional(z.number()) }) } };
	const parse = (lookup: typeof registry, ids: string[]): ParsedActionSequence => {
		const parsed = parseActions(
			lookup,
			ids.map((id, index) => entry(`${id}-${index}`)),
			options,
		);
		if (!parsed.success) throw new Error('expected the entries to parse');
		return parsed.data;
	};
	const renamed = (actions: ParsedActionSequence, ids: string[]): ParsedActionSequence =>
		actions.map((action, index) => ({ ...(action as object), id: ids[index] })) as unknown as ParsedActionSequence;

	test('is refused before any handler starts or timer is armed', async () => {
		const execute = vi.fn(() => ({ success: true as const }));
		const lookup = createRegistry('Action', [{ ...track, execute }]);
		const dispatcher = new ActionDispatcher(lookup);
		const parsed = parseActions(
			lookup,
			[
				{ id: 'a', $type: 'track', triggers: [{ trigger: 'go', debounce: 50 }] },
				{ id: 'b', $type: 'track' },
			],
			options,
		);
		if (!parsed.success) throw new Error('expected the entries to parse');
		const actions = renamed(parsed.data, ['a', 'a']);
		await expect(dispatcher.dispatch({ actions, trigger: 'go', context: {} })).rejects.toThrow(
			"[1].id: Action id 'a' is already used at [0].id: it must be unique.",
		);
		await dispatcher.flush();
		expect(execute).not.toHaveBeenCalled();
	});

	test('names every repeat and reaches into a group', async () => {
		const dispatcher = new ActionDispatcher(registry);
		const [first, second, third] = renamed(parse(registry, ['x', 'y', 'z']), ['a', 'a', 'a']);
		const actions = [first!, [second!], third!] as ParsedActionSequence;
		const error = await dispatcher
			.dispatch({ actions, trigger: 'go', context: {} })
			.catch((thrown: unknown) => thrown);
		expect(error).toBeInstanceOf(Error);
		expect((error as Error).message).toContain('[1][0].id');
		expect((error as Error).message).toContain('[2].id');
	});

	test('a sequence of distinct ids dispatches', async () => {
		const dispatcher = new ActionDispatcher(registry);
		const results = await dispatcher.dispatch({ actions: parse(registry, ['a', 'b']), trigger: 'go', context: {} });
		expect(results.map((result) => result.actionId)).toEqual(['a-0', 'b-1']);
	});

	test('dispatchSync runs nothing and logs the refusal', async () => {
		const execute = vi.fn(() => ({ success: true as const }));
		const lookup = createRegistry('Action', [{ ...track, execute }]);
		const actions = renamed(parse(lookup, ['x', 'y']), ['a', 'a']);
		const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		new ActionDispatcher(lookup).dispatchSync({ actions, trigger: 'go', context: {} });
		await vi.waitFor(() => expect(error).toHaveBeenCalled());
		expect(execute).not.toHaveBeenCalled();
		error.mockRestore();
	});
});
