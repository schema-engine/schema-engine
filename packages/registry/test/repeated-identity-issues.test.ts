import { describe, expect, test } from 'vitest';
import { repeatedIdentityIssues } from '../src';

describe('repeatedIdentityIssues', () => {
	test('returns nothing when every key is used once', () => {
		expect(
			repeatedIdentityIssues([
				{ key: 'a', path: [0, 'id'] },
				{ key: 'b', path: [1, 'id'] },
			]),
		).toEqual([]);
	});

	test('reports a repeat at the repeated entry and names the first path', () => {
		const issues = repeatedIdentityIssues(
			[
				{ key: 'track', path: ['actions', 0, 'id'] },
				{ key: 'other', path: ['actions', 1, 'id'] },
				{ key: 'track', path: ['actions', 2, 1, 'id'] },
			],
			{ label: 'Action id' },
		);
		expect(issues).toEqual([
			{
				code: 'registry/duplicate-identity',
				message: "Action id 'track' is already used at actions[0].id: it must be unique.",
				path: ['actions', 2, 1, 'id'],
				received: 'track',
			},
		]);
	});

	test('reports every later use of a key against the first', () => {
		const issues = repeatedIdentityIssues([
			{ key: 'x', path: [0] },
			{ key: 'x', path: [1] },
			{ key: 'x', path: [2] },
		]);
		expect(issues.map((issue) => issue.path)).toEqual([[1], [2]]);
		expect(issues.every((issue) => issue.message.includes('[0]'))).toBe(true);
	});

	test('treats keys as case-sensitive text', () => {
		expect(
			repeatedIdentityIssues([
				{ key: 'Save', path: [0] },
				{ key: 'save', path: [1] },
			]),
		).toEqual([]);
	});

	test('counts a key already used as the first use, and does not check the used keys against each other', () => {
		const used = [
			{ key: 'save', path: ['actions', 0, 'id'] },
			{ key: 'save', path: ['actions', 1, 'id'] },
		];
		const issues = repeatedIdentityIssues(
			[
				{ key: 'save', path: ['steps', 0, 'actions', 0, 'id'] },
				{ key: 'notify', path: ['steps', 0, 'actions', 1, 'id'] },
			],
			{ used },
		);
		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({ path: ['steps', 0, 'actions', 0, 'id'] });
		expect(issues[0]?.message).toContain('actions[0].id');
	});

	test('reads a path segment given as { key }', () => {
		const issues = repeatedIdentityIssues([
			{ key: 'a', path: [{ key: 'steps' }, { key: 0 }, 'id'] },
			{ key: 'a', path: [{ key: 'steps' }, { key: 1 }, 'id'] },
		]);
		expect(issues[0]?.message).toContain('steps[0].id');
	});

	test('names the identity "Identity" without a label', () => {
		const [issue] = repeatedIdentityIssues([
			{ key: 'a', path: [0] },
			{ key: 'a', path: [1] },
		]);
		expect(issue?.message.startsWith("Identity 'a'")).toBe(true);
	});
});
