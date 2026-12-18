import { describe, expect, test } from 'vitest';
import { budgetLabelProblems, moduleProblems } from './dist-bundle.ts';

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

const report = (reached: string[], lazyEntries: string[]) => ({ reached, lazyEntries });

describe('moduleProblems', () => {
	const expectation = {
		label: 'app',
		modules: { onDemand: ['a/debugger.js'], reached: ['a/debugger.css'] },
	};

	test('accepts a bundle that reaches the stylesheet and loads the debugger on demand', () => {
		expect(
			moduleProblems(expectation, report(['x/a/debugger.js', 'x/a/debugger.css'], ['x/a/debugger.js'])),
		).toEqual([]);
	});

	test('names a module that no chunk loads on demand, as when the debugger is swapped for another module', () => {
		expect(moduleProblems(expectation, report(['x/b/csrf.js', 'x/a/debugger.css'], ['x/b/csrf.js']))).toEqual([
			"app: 'a/debugger.js' is not the entry of a chunk that loads on demand",
		]);
	});

	test('names a module that must be reached and is not', () => {
		expect(moduleProblems(expectation, report(['x/a/debugger.js'], ['x/a/debugger.js']))).toEqual([
			"app: 'a/debugger.css' is not reached",
		]);
	});

	test('names a module that must be absent and is reached, as when a static stylesheet import returns', () => {
		const production = { label: 'prod', modules: { absent: ['a/debugger.js', 'a/debugger.css'] } };
		expect(moduleProblems(production, report(['x/a/debugger.css'], []))).toEqual([
			"prod: 'a/debugger.css' is reached, so a production build still holds it",
		]);
		expect(moduleProblems(production, report([], []))).toEqual([]);
	});

	test('has no expectation of a fixture that states none', () => {
		expect(moduleProblems({ label: 'app' }, report(['x'], ['x']))).toEqual([]);
	});
});
