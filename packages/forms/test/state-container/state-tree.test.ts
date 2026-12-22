import { describe, expect, test } from 'vitest';
import { entries, setSelfAt, setSelfEach, type Tree } from '@/state-container/state-tree';

const isArrayAt = (path: string): boolean => path === 'rows';

describe('setSelfEach', () => {
	const start = setSelfEach<string>(
		undefined,
		[
			['', 'form'],
			['rows.1.name', 'b'],
			['address.street', 's'],
		],
		isArrayAt,
	);
	const writes: Array<[string, string | undefined]> = [
		['rows.3.name', 'd'],
		['rows.1.name', undefined],
		['address', 'a'],
		['address.street', undefined],
		['missing.below', undefined],
	];

	test('leaves the tree that writing each path by itself leaves', () => {
		const oneByOne = writes.reduce<Tree<string>>(
			(tree, [path, self]) => setSelfAt(tree, path, self, isArrayAt),
			start,
		);
		const together = setSelfEach(start, writes, isArrayAt);
		expect(together).toEqual(oneByOne);
		expect(entries(together)).toEqual([
			['', 'form'],
			['rows.3.name', 'd'],
			['address', 'a'],
		]);
	});

	test('is the same tree when every path already holds its state', () => {
		expect(
			setSelfEach(
				start,
				[
					['rows.1.name', 'b'],
					['missing', undefined],
				],
				isArrayAt,
			),
		).toBe(start);
	});
});
