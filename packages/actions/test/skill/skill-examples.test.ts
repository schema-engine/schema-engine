import { describe, expect, test } from 'vitest';
import { registry, run } from '../../../../test-utils/skill-examples/actions/dispatch';
import { createEditor } from '../../../../test-utils/skill-examples/actions/debounce';

describe('the dispatch example of the skill', () => {
	test('a parsed sequence runs in order, and a group runs together, with results in configuration order', async () => {
		const sent: string[] = [];
		const { results } = await run(
			[
				{ $type: 'notify', id: 'first', channel: 'a' },
				[
					{ $type: 'notify', id: 'second', channel: 'b' },
					{ $type: 'notify', id: 'third', channel: 'c' },
				],
				{ $type: 'notify', id: 'last', channel: 'd' },
			],
			sent,
		);

		expect(sent).toEqual(['a', 'b', 'c', 'd']);
		expect(
			results?.map(({ actionId, sequenceIndex, groupIndex, status }) => [
				actionId,
				sequenceIndex,
				groupIndex,
				status,
			]),
		).toEqual([
			['first', 0, undefined, 'succeeded'],
			['second', 1, 0, 'succeeded'],
			['third', 1, 1, 'succeeded'],
			['last', 2, undefined, 'succeeded'],
		]);
	});

	test('a failure with shouldContinue false stops the sequence', async () => {
		const sent: string[] = [];
		const { results } = await run(
			[
				{ $type: 'notify', id: 'broken', channel: 'broken' },
				{ $type: 'notify', id: 'after', channel: 'z' },
			],
			sent,
		);

		expect(sent).toEqual(['broken']);
		expect(results).toMatchObject([{ actionId: 'broken', status: 'failed', error: 'No such channel' }]);
	});

	test('an entry that fails its schema, and a type nothing registers, are issues at their index and never reach a handler', async () => {
		const sent: string[] = [];
		const { issues, results } = await run(
			[
				{ $type: 'notify', id: 'ok', channel: 'a' },
				[
					{ $type: 'notify', id: 'bad' },
					{ $type: 'missing', id: 'unknown' },
				],
			],
			sent,
		);

		expect(results).toBeUndefined();
		expect(issues?.map(({ path }) => path)).toEqual([
			[1, 0, 'channel'],
			[1, 1, '$type'],
		]);
		expect(sent).toEqual([]);
	});

	test('the registry holds the registration by its $type', () => {
		expect(registry.keys()).toEqual(['notify']);
	});
});

describe('the debounce example of the skill', () => {
	const entries = [
		{ id: 'draft', $type: 'save', triggers: [{ trigger: 'edit', debounce: 60_000 }] },
		{ id: 'history', $type: 'save', triggers: ['edit'] },
	];

	test('a plain item runs every edit, and a debounced one keeps the newest run of each lane until flush starts it', async () => {
		const reported: string[] = [];
		const editor = createEditor(entries, (results) =>
			reported.push(...results.map(({ actionId, status }) => `${actionId}: ${status}`)),
		);
		if ('issues' in editor) throw new Error('the entries should parse');

		const plain = await Promise.all([
			editor.edit('title', 'A'),
			editor.edit('title', 'Ad'),
			editor.edit('body', 'B'),
		]);
		expect(plain.flat().map(({ actionId }) => actionId)).toEqual(['history', 'history', 'history']);
		expect(editor.saved.toSorted()).toEqual(['history: A', 'history: Ad', 'history: B']);

		await editor.leave();
		expect(editor.saved.slice(3).toSorted()).toEqual(['draft: Ad', 'draft: B']);
		expect(reported).toEqual(['draft: succeeded', 'draft: succeeded']);
	});

	test('cancel drops the pending debounced runs', async () => {
		const editor = createEditor(entries.slice(0, 1), () => {});
		if ('issues' in editor) throw new Error('the entries should parse');

		await editor.edit('title', 'A');
		editor.close();
		await editor.leave();
		expect(editor.saved).toEqual([]);
	});

	test('a bad debounce, a debounced group member, a trigger listed twice and an option a trigger does not take are issues at the item', () => {
		const result = createEditor(
			[
				{ id: 'a', $type: 'save', triggers: [{ trigger: 'edit', debounce: -1 }] },
				{ id: 'b', $type: 'save', triggers: [{ trigger: 'edit', debounce: { wait: 500, maxWait: 100 } }] },
				[{ id: 'c', $type: 'save', triggers: [{ trigger: 'edit', debounce: 100 }] }],
				{ id: 'd', $type: 'save', triggers: ['edit', { trigger: 'edit' }] },
				{ id: 'e', $type: 'save', triggers: [{ trigger: 'submit', debounce: 100 }] },
			],
			() => {},
		);

		expect(result.issues?.map(({ path }) => path)).toEqual([
			[0, 'triggers', 0, 'debounce'],
			[1, 'triggers', 0, 'debounce'],
			[2, 0, 'triggers', 0, 'debounce'],
			[3, 'triggers', 1],
			[4, 'triggers', 0, 'debounce'],
		]);
	});
});
