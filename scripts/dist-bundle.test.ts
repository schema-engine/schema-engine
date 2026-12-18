import { describe, expect, test } from 'vitest';
import type { BundleReport } from './bundle-weight.ts';
import { budgetLabelProblems, lazyChunkProblem } from './dist-bundle.ts';

describe('budgetLabelProblems', () => {
	test('accepts budgets that each name exactly one report', () => {
		expect(budgetLabelProblems(['a', 'b'], ['a', 'b', 'c'])).toEqual([]);
	});

	test('names a budget whose label no report has, as after a fixture is renamed', () => {
		expect(budgetLabelProblems(['a', 'old name'], ['a', 'new name'])).toEqual([
			"the budget 'old name' matches no bundle: a fixture was renamed or removed",
		]);
	});

	test('names a budget whose label two reports share', () => {
		expect(budgetLabelProblems(['a'], ['a', 'a'])).toEqual(["the budget 'a' matches 2 bundles"]);
	});
});

describe('lazyChunkProblem', () => {
	const report = (minified: number, totalMinified: number) =>
		({ label: 'app', minified, totalMinified }) as BundleReport;

	test('accepts a bundle with a chunk that loads on demand when it must have one', () => {
		expect(lazyChunkProblem({ label: 'app', lazyChunk: true }, report(100, 130))).toBeUndefined();
	});

	test('names a bundle that must split and does not, as when the lazy module is gone', () => {
		expect(lazyChunkProblem({ label: 'app', lazyChunk: true }, report(100, 100))).toBe(
			'app: no chunk loads on demand, so the lazy import is gone or inlined',
		);
	});

	test('names a bundle that must hold no chunk and has one, as when a production check no longer removes the import', () => {
		expect(lazyChunkProblem({ label: 'app', lazyChunk: false }, report(100, 130))).toBe(
			'app: a chunk still loads on demand, so the production check no longer removes the import',
		);
	});

	test('has no expectation of a fixture that states none', () => {
		expect(lazyChunkProblem({ label: 'app' }, report(100, 130))).toBeUndefined();
	});
});
