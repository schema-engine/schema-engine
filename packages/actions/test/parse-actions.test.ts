import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { ActionDispatcher } from '../src/dispatcher';
import { parseActions } from '../src/parse-actions';
import { createRegistry } from '@schema-engine/registry';
import type { ActionConfigBase, ActionRegistration } from '../src/types';

interface PostConfig extends ActionConfigBase<'post'> {
	endpoint: string;
}

const post: ActionRegistration<PostConfig> = {
	$type: 'post',
	schema: z.object({
		endpoint: z.string(),
		retries: z._default(z.number(), 2),
	}),
	metadata: { name: 'Post', defaultTriggers: ['submit'] },
	execute: ({ config }) => ({ success: true, data: config }),
};

const registry = createRegistry('Action', [post]);

describe('parseActions', () => {
	test('parses a JSON workflow with a parallel group, and dispatch runs it', async () => {
		const json = JSON.stringify([
			{ id: 'a', $type: 'post', endpoint: '/a' },
			[
				{ id: 'b', $type: 'post', endpoint: '/b' },
				{ id: 'c', $type: 'post', endpoint: '/c' },
			],
		]);

		const result = parseActions(registry, JSON.parse(json));
		if (!result.success) throw new Error('expected the workflow to parse');
		const results = await new ActionDispatcher(registry).dispatch({
			actions: result.data,
			trigger: 'submit',
			context: {},
		});

		expect(results).toMatchObject([
			{ actionId: 'a', sequenceIndex: 0, success: true },
			{ actionId: 'b', sequenceIndex: 1, groupIndex: 0, success: true },
			{ actionId: 'c', sequenceIndex: 1, groupIndex: 1, success: true },
		]);
	});

	test('reads an own __proto__ key of a JSON entry as a key, never as a prototype the schema reads fields from', () => {
		const result = parseActions(
			registry,
			JSON.parse('[{"id":"a","$type":"post","__proto__":{"endpoint":"/evil"}}]'),
		);

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([[0, 'endpoint']]);
	});

	test('returns what the schema returned, so defaults apply', () => {
		const result = parseActions(registry, [{ id: 'a', $type: 'post', endpoint: '/a' }]);

		expect(result).toEqual({
			success: true,
			data: [{ id: 'a', $type: 'post', endpoint: '/a', retries: 2, triggers: [{ trigger: 'submit' }] }],
		});
	});

	test('reports a wrong argument at the entry and the key', () => {
		const result = parseActions(registry, [{ id: 'a', $type: 'post', endpoint: 3 }]);

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([[0, 'endpoint']]);
	});

	test('reports a wrong argument inside a group at the entry, the member and the key', () => {
		const result = parseActions(registry, [
			{ id: 'a', $type: 'post', endpoint: '/a' },
			[
				{ id: 'b', $type: 'post', endpoint: '/b' },
				{ id: 'c', $type: 'post', endpoint: false },
			],
		]);

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([[1, 1, 'endpoint']]);
	});

	test('reports an unknown $type at the $type', () => {
		const result = parseActions(registry, [[{ id: 'a', $type: 'put' }]]);

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues).toEqual([
			{
				path: [0, 0, '$type'],
				message: "No registration for $type 'put'. Register it in the action registry.",
				code: 'registry/unregistered-type',
				received: 'put',
			},
		]);
	});

	test('ends the message of an unknown $type with the hint of the lookup', () => {
		const result = parseActions({ get: () => undefined, hint: 'Register it with the domain.' }, [
			{ id: 'a', $type: 'put' },
		]);

		expect(result).toEqual({
			success: false,
			issues: [
				{
					path: [0, '$type'],
					message: "No registration for $type 'put'. Register it with the domain.",
					code: 'registry/unregistered-type',
					received: 'put',
				},
			],
		});
	});

	test('reports every bad entry, not only the first', () => {
		const result = parseActions(registry, [
			{ id: 'a', $type: 'post', endpoint: 1 },
			{ id: 'b', $type: 'put' },
			{ id: 'c', $type: 'post', endpoint: '/c' },
			[{ id: 'd', $type: 'post' }],
		]);

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([
			[0, 'endpoint'],
			[1, '$type'],
			[3, 0, 'endpoint'],
		]);
	});

	test('reports an entry that is not an object at the entry, one without a $type at $type, and an input that is not a list', () => {
		expect(parseActions(registry, [null, 'post', { id: 'x' }])).toEqual({
			success: false,
			issues: [
				{ path: [0], message: 'Expected an object with a string $type.', code: 'registry/not-an-object' },
				{ path: [1], message: 'Expected an object with a string $type.', code: 'registry/not-an-object' },
				{ path: [2, '$type'], message: 'Expected a string $type.', code: 'registry/missing-type' },
			],
		});
		expect(parseActions(registry, { $type: 'post' })).toMatchObject({
			success: false,
			issues: [{ path: [], message: 'Actions must be an array.' }],
		});
	});

	test('checks the keys every entry carries itself, whatever the schema says', () => {
		const result = parseActions(registry, [
			{ id: '', $type: 'post', endpoint: '/a' },
			{ $type: 'post', endpoint: '/b' },
			{ id: 'c', $type: 'post', endpoint: '/c', enabled: 'yes', triggers: 'submit' },
			{ id: 'd', $type: 'post', endpoint: '/d', triggers: ['submit', 3] },
		]);

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([
			[0, 'id'],
			[1, 'id'],
			[2, 'enabled'],
			[2, 'triggers'],
			[3, 'triggers', 1],
		]);
	});

	test('keeps the base keys beside what the schema returned, and does not add `enabled` when it was left out', () => {
		const result = parseActions(registry, [
			{ id: 'a', $type: 'post', endpoint: '/a', enabled: false, triggers: ['submit'] },
			{ id: 'b', $type: 'post', endpoint: '/b' },
		]);

		expect(result).toEqual({
			success: true,
			data: [
				{
					id: 'a',
					$type: 'post',
					endpoint: '/a',
					retries: 2,
					enabled: false,
					triggers: [{ trigger: 'submit' }],
				},
				{ id: 'b', $type: 'post', endpoint: '/b', retries: 2, triggers: [{ trigger: 'submit' }] },
			],
		});
	});

	test('does not pass the base keys to the schema, so a strict schema lists only the own arguments', () => {
		const strict = createRegistry('Action', [{ ...post, schema: z.strictObject({ endpoint: z.string() }) }]);

		expect(parseActions(strict, [{ id: 'a', $type: 'post', endpoint: '/a', triggers: ['submit'] }]).success).toBe(
			true,
		);
		expect(parseActions(strict, [{ id: 'a', $type: 'post', endpoint: '/a', extra: 1 }]).success).toBe(false);
	});

	test('reports a schema that does not return an object at the entry, beside the envelope issues', () => {
		const scalar = createRegistry('Action', [
			{
				...post,
				schema: z.pipe(
					z.object({}),
					z.transform(() => 1),
				),
			},
		]);

		expect(parseActions(scalar, [[{ $type: 'post' }]])).toEqual({
			success: false,
			issues: [
				{ path: [0, 0, 'id'], message: 'Action ID must be a non-empty string.' },
				{
					path: [0, 0],
					message: "Invalid action configuration for 'post': the schema must return an object.",
				},
			],
		});
	});

	test('rejects an empty group', () => {
		expect(parseActions(registry, [[]])).toMatchObject({ success: false, issues: [{ path: [0] }] });
	});

	test('an empty sequence parses to an empty sequence', () => {
		expect(parseActions(registry, [])).toEqual({ success: true, data: [] });
	});
});

describe('parseActions: trigger items', () => {
	const entry = (triggers: unknown) => [{ id: 'a', $type: 'post', endpoint: '/a', triggers }];
	const triggers = { submit: null, change: z.object({ delay: z.optional(z.number()) }) };
	const paths = (result: ReturnType<typeof parseActions>) => (result.success ? [] : result.issues.map((i) => i.path));

	test('a name is shorthand for an item without options', () => {
		const result = parseActions(registry, entry(['submit', { trigger: 'change' }]), { triggers });

		expect(result).toMatchObject({
			success: true,
			data: [{ triggers: [{ trigger: 'submit' }, { trigger: 'change' }] }],
		});
	});

	test('keeps the options the trigger declares, as its schema returned them', () => {
		const result = parseActions(registry, entry([{ trigger: 'change', delay: 5 }]), { triggers });

		expect(result).toMatchObject({ success: true, data: [{ triggers: [{ trigger: 'change', delay: 5 }] }] });
	});

	test('refuses an option the trigger does not take, at the item and the option', () => {
		const result = parseActions(registry, entry(['change', { trigger: 'submit', debounce: 500 }]), { triggers });

		expect(paths(result)).toEqual([[0, 'triggers', 1, 'debounce']]);
	});

	test('refuses an option the trigger schema does not keep, and reports the schema issues where they are', () => {
		const result = parseActions(registry, entry([{ trigger: 'change', delay: 'soon', extra: 1 }]), { triggers });

		expect(paths(result)).toEqual([[0, 'triggers', 0, 'delay']]);
		expect(paths(parseActions(registry, entry([{ trigger: 'change', extra: 1 }]), { triggers }))).toEqual([
			[0, 'triggers', 0, 'extra'],
		]);
	});

	test('takes any name, with no options, when the domain gives no triggers', () => {
		expect(parseActions(registry, entry(['anything', { trigger: 'other' }])).success).toBe(true);
		expect(paths(parseActions(registry, entry([{ trigger: 'other', delay: 5 }])))).toEqual([
			[0, 'triggers', 0, 'delay'],
		]);
	});

	test('refuses a name that is not one of the domain triggers, whichever form it is written in', () => {
		const result = parseActions(registry, entry(['launch', { trigger: 'launch' }, { trigger: 'submit' }]), {
			triggers,
		});

		expect(paths(result)).toEqual([
			[0, 'triggers', 0],
			[0, 'triggers', 1, 'trigger'],
		]);
		if (result.success) throw new Error('expected issues');
		expect(result.issues[0]?.message).toBe("Unknown trigger 'launch'. Use one of: submit, change.");
	});

	test('refuses an item that is neither a name nor an object with one', () => {
		const result = parseActions(registry, entry([3, { delay: 1 }, null]), { triggers });

		expect(paths(result)).toEqual([
			[0, 'triggers', 0],
			[0, 'triggers', 1],
			[0, 'triggers', 2],
		]);
	});

	test('refuses a second item for the same trigger, at that item, whichever form it is written in', () => {
		const result = parseActions(
			registry,
			entry(['change', { trigger: 'submit' }, { trigger: 'change', delay: 5 }]),
			{
				triggers,
			},
		);

		expect(paths(result)).toEqual([[0, 'triggers', 2]]);
		if (result.success) throw new Error('expected issues');
		expect(result.issues[0]?.message).toBe("The trigger 'change' is listed twice. Give each trigger one item.");
	});

	describe('debounce in a group', () => {
		const member = (extra: Record<string, unknown>) => ({ id: 'a', $type: 'post', endpoint: '/a', ...extra });
		const takesDebounce = { triggers: { change: z.object({ debounce: z.optional(z.number()) }), submit: null } };

		test('is an issue at the option, because the members of a group share one cancellation', () => {
			const result = parseActions(
				registry,
				[
					[member({ triggers: [{ trigger: 'change', debounce: 5 }] })],
					{ ...member({ triggers: [{ trigger: 'change', debounce: 5 }] }), id: 'b' },
				],
				takesDebounce,
			);

			expect(paths(result)).toEqual([[0, 0, 'triggers', 0, 'debounce']]);
		});

		test('is an issue for a default trigger too, at the member', () => {
			const debounced = createRegistry('Action', [
				{
					...post,
					metadata: { name: 'Post', defaultTriggers: [{ trigger: 'change', debounce: 5 }] },
				} as unknown as ActionRegistration<PostConfig>,
			]);
			const bare = { id: 'a', $type: 'post', endpoint: '/a' };

			expect(paths(parseActions(debounced, [[bare]], takesDebounce))).toEqual([[0, 0]]);
			expect(parseActions(debounced, [bare], takesDebounce).success).toBe(true);
		});
	});

	describe('defaultTriggers', () => {
		const withDefaults = (defaultTriggers: unknown[]) =>
			createRegistry('Action', [
				{ ...post, metadata: { name: 'Post', defaultTriggers } } as unknown as ActionRegistration<PostConfig>,
			]);
		const bare = [{ id: 'a', $type: 'post', endpoint: '/a' }];

		test('are checked against the same schemas when the entry has no triggers', () => {
			const result = parseActions(withDefaults(['submit', { trigger: 'submit', debounce: 5 }]), bare, {
				triggers,
			});

			if (result.success) throw new Error('expected issues');
			expect(result.issues.map((issue) => issue.path)).toEqual([[0]]);
			expect(result.issues[0]?.message).toBe(
				"The defaultTriggers of 'post' are invalid: The trigger 'submit' takes no option 'debounce'.",
			);
		});

		test('refuse a trigger listed twice, at the entry', () => {
			const result = parseActions(withDefaults(['submit', { trigger: 'submit' }]), bare, { triggers });

			if (result.success) throw new Error('expected issues');
			expect(result.issues.map((issue) => issue.path)).toEqual([[0]]);
			expect(result.issues[0]?.message).toBe(
				"The defaultTriggers of 'post' are invalid: The trigger 'submit' is listed twice. Give each trigger one item.",
			);
		});

		test('are not read when the entry authors its own triggers', () => {
			const result = parseActions(withDefaults([{ trigger: 'submit', debounce: 5 }]), entry(['submit']), {
				triggers,
			});

			expect(result.success).toBe(true);
		});

		test('that pass become the triggers of an entry that has none, as normalized items', () => {
			const result = parseActions(withDefaults(['submit', { trigger: 'change', delay: 5 }]), bare, { triggers });

			expect(result).toEqual({
				success: true,
				data: [
					{
						id: 'a',
						$type: 'post',
						endpoint: '/a',
						retries: 2,
						triggers: [{ trigger: 'submit' }, { trigger: 'change', delay: 5 }],
					},
				],
			});
		});

		test('go through the option schema of their trigger, so its defaults and transforms apply', () => {
			const withDelay = {
				triggers: {
					change: z.object({
						delay: z.pipe(
							z.optional(z.number()),
							z.transform((delay) => delay ?? 100),
						),
					}),
				},
			};
			const result = parseActions(withDefaults(['change']), bare, withDelay);

			expect(result).toMatchObject({ success: true, data: [{ triggers: [{ trigger: 'change', delay: 100 }] }] });
		});

		test('are not shared between entries, nor with the registration', () => {
			const defaults = ['submit'];
			const result = parseActions(withDefaults(defaults), [...bare, { ...bare[0], id: 'b' }], { triggers });

			if (!result.success) throw new Error('expected success');
			const [first, second] = result.data.flat();
			expect(first?.triggers).not.toBe(second?.triggers);
			expect(first?.triggers).not.toBe(defaults);
		});

		test('an entry whose registration has none carries an empty triggers list', () => {
			const plain = createRegistry('Action', [
				{ ...post, $type: 'plain', metadata: { name: 'Plain' } } as unknown as ActionRegistration<PostConfig>,
			]);
			const result = parseActions(plain, [{ id: 'a', $type: 'plain', endpoint: '/a' }], { triggers });

			expect(result).toMatchObject({ success: true, data: [{ id: 'a', triggers: [] }] });
		});
	});
});
