import { describe, expect, test } from 'vitest';
import { findCycles, type GraphEdge } from '@/lib/validate-form/derivation-graph';

const graph = (edges: Record<string, Array<string | [string, string]>>): ReadonlyMap<string, GraphEdge[]> =>
	new Map(
		Object.entries(edges).map(([from, to]) => [
			from,
			to.map((edge) => (typeof edge === 'string' ? { to: edge } : { to: edge[0], input: edge[1] })),
		]),
	);

describe('findCycles', () => {
	test('a graph with no cycle has none', () => {
		expect(findCycles(graph({ 'd:a': [['f:x', 'x']], 'd:b': [['d:a', 'a']], 'f:x': [] }), ['d:a', 'd:b'])).toEqual(
			[],
		);
	});

	test('a derivation that reads itself is a cycle of one', () => {
		expect(findCycles(graph({ 'd:a': [['d:a', 'self']] }), ['d:a'])).toEqual([
			{ nodes: ['d:a'], at: { from: 'd:a', input: 'self' } },
		]);
	});

	test('two derivations that read each other are one cycle, reported at the earlier derivation', () => {
		const cycles = findCycles(graph({ 'd:a': [['d:b', 'b']], 'd:b': [['d:a', 'a']] }), ['d:a', 'd:b']);
		expect(cycles).toEqual([{ nodes: ['d:a', 'd:b'], at: { from: 'd:a', input: 'b' } }]);
	});

	test('a cycle through a field default and a constraint is found, with its nodes in order from the derivation', () => {
		const cycles = findCycles(
			graph({
				'd:sum': [['f:a', 'a']],
				'f:a': ['f:b'],
				'f:b': ['d:sum'],
			}),
			['d:sum'],
		);
		expect(cycles).toEqual([{ nodes: ['d:sum', 'f:a', 'f:b'], at: { from: 'd:sum', input: 'a' } }]);
	});

	test('a cycle is reported once however many derivations reach it', () => {
		const cycles = findCycles(
			graph({ 'd:a': [['d:b', 'b']], 'd:b': [['d:c', 'c']], 'd:c': [['d:b', 'b']], 'd:z': [['d:b', 'b']] }),
			['d:a', 'd:z', 'd:b', 'd:c'],
		);
		expect(cycles).toHaveLength(1);
		expect(cycles[0]?.nodes).toEqual(['d:b', 'd:c']);
		expect(cycles[0]?.at).toEqual({ from: 'd:b', input: 'c' });
	});

	test('two separate cycles are two cycles', () => {
		const cycles = findCycles(graph({ 'd:a': [['d:a', 'x']], 'd:b': [['d:c', 'y']], 'd:c': [['d:b', 'z']] }), [
			'd:a',
			'd:b',
			'd:c',
		]);
		expect(cycles.map(({ nodes }) => nodes)).toEqual([['d:a'], ['d:b', 'd:c']]);
	});

	test('a cycle of fields alone, which no derivation is in, is not reported', () => {
		expect(findCycles(graph({ 'f:a': ['f:b'], 'f:b': ['f:a'], 'd:x': [['f:a', 'a']] }), ['d:x'])).toEqual([]);
	});

	test('a derivation in a group of fields that read each other is found whichever way the search enters it', () => {
		const cycles = findCycles(
			graph({
				'd:reader': [['f:a', 'x']],
				'f:a': ['f:b', 'f:c'],
				'f:b': ['f:a'],
				'f:c': ['d:loop'],
				'd:loop': [['f:b', 'y']],
			}),
			['d:reader', 'd:loop'],
		);
		expect(cycles).toEqual([{ nodes: ['d:loop', 'f:b', 'f:a', 'f:c'], at: { from: 'd:loop', input: 'y' } }]);
	});
});
