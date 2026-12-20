import path from 'node:path';
import { describe, expect, test } from 'vitest';
import {
	budgetLabelProblems,
	debuggerRecipe,
	jsonSchemaControlProblems,
	jsonSchemaModuleProblems,
	moduleProblems,
	recipeProblems,
} from './dist-bundle.ts';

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

const report = (reached: string[], lazyEntries: string[], held: string[] = []) => ({
	reached,
	lazyEntries,
	modules: Object.fromEntries(held.map((module) => [module, 1])),
});

describe('moduleProblems', () => {
	const expectation = {
		label: 'app',
		modules: { onDemand: ['/pkg/dist/debugger.js'], reached: ['/pkg/dist/debugger.css'] },
	};

	test('accepts a bundle that reaches the stylesheet and loads the debugger on demand', () => {
		expect(
			moduleProblems(
				expectation,
				report(['/pkg/dist/debugger.js', '/pkg/dist/debugger.css'], ['/pkg/dist/debugger.js']),
			),
		).toEqual([]);
	});

	test('names a module that no chunk loads on demand, as when the debugger is swapped for another module', () => {
		expect(
			moduleProblems(expectation, report(['/pkg/dist/csrf.js', '/pkg/dist/debugger.css'], ['/pkg/dist/csrf.js'])),
		).toEqual(["app: '/pkg/dist/debugger.js' is not the entry of a chunk that loads on demand"]);
	});

	test('does not take a path that only ends like the module for the module', () => {
		expect(
			moduleProblems(
				expectation,
				report(['/other-pkg/dist/debugger.js', '/pkg/dist/debugger.css'], ['/other-pkg/dist/debugger.js']),
			),
		).toEqual(["app: '/pkg/dist/debugger.js' is not the entry of a chunk that loads on demand"]);
	});

	test('names a module that must be reached and is not', () => {
		expect(moduleProblems(expectation, report(['/pkg/dist/debugger.js'], ['/pkg/dist/debugger.js']))).toEqual([
			"app: '/pkg/dist/debugger.css' is not reached",
		]);
	});

	test('names a module that must be absent and is reached, as when a static stylesheet import returns', () => {
		const production = { label: 'prod', modules: { absent: ['/pkg/dist/debugger.js', '/pkg/src/debugger.css'] } };
		expect(moduleProblems(production, report(['/pkg/src/debugger.css'], []))).toEqual([
			"prod: '/pkg/src/debugger.css' is reached, so a production build still holds it",
		]);
		expect(moduleProblems(production, report([], []))).toEqual([]);
	});

	test('reads the bytes of a module under the relative path the bundler reports, and names one that must add none', () => {
		const shell = path.resolve(process.cwd(), 'pkg/dist/shell.js');
		const relative = path.relative(process.cwd(), shell);
		const app = { label: 'app', modules: { shakenOut: [shell] } };
		expect(relative).not.toBe(shell);
		expect(moduleProblems(app, report([shell], []))).toEqual([]);
		expect(moduleProblems(app, report([shell], [], [relative]))).toEqual([
			`app: '${shell}' adds bytes to the bundle, so it was not shaken out`,
		]);
	});

	test('names a module that must add bytes and adds none, as when a path names no module of the bundle', () => {
		const shell = path.resolve(process.cwd(), 'pkg/dist/shell.js');
		const app = { label: 'app', modules: { contributes: [shell] } };
		expect(moduleProblems(app, report([shell], [], [path.relative(process.cwd(), shell)]))).toEqual([]);
		expect(moduleProblems(app, report([shell], []))).toEqual([`app: '${shell}' adds no bytes to the bundle`]);
	});

	test('has no expectation of a fixture that states none', () => {
		expect(moduleProblems({ label: 'app' }, report(['x'], ['x']))).toEqual([]);
	});
});

describe('jsonSchemaModuleProblems', () => {
	test('names the converter of zod when an app has bytes of it', () => {
		expect(
			jsonSchemaModuleProblems('app', {
				modules: { '/n/zod/v4/core/to-json-schema.js': 10, '/p/forms/dist/index.js': 10 },
			}),
		).toEqual([
			"app: '/zod/v4/core/to-json-schema.js' has bytes in it, though nothing in it imports @schema-engine/forms/json-schema",
		]);
	});

	test('accepts an app that has neither module', () => {
		expect(jsonSchemaModuleProblems('app', { modules: { '/p/forms/dist/index.js': 1 } })).toEqual([]);
	});

	test('a control that has both modules is accepted, and one that misses one is named', () => {
		const both = {
			'/n/zod/v4/core/to-json-schema.js': 1,
			'/n/zod/v4/core/json-schema-processors.js': 1,
		};
		expect(jsonSchemaControlProblems('entry', { modules: both })).toEqual([]);
		expect(jsonSchemaControlProblems('entry', { modules: { '/n/zod/v4/core/to-json-schema.js': 1 } })).toHaveLength(
			1,
		);
	});
});

describe('the recipe of the docs', () => {
	const recipe = debuggerRecipe();

	test('loads the debugger and its stylesheet only when the lazy callback runs, and resolves the debugger', async () => {
		expect(await recipeProblems(recipe)).toEqual([]);
	});

	test('names a typo in the member it resolves', async () => {
		const typo = recipe.replace('module.FormDebugger', 'module.FormDebuger');
		expect(typo).not.toBe(recipe);
		expect(await recipeProblems(typo)).toEqual(['the lazy callback resolves a default that is not FormDebugger']);
	});

	test('names both imports when they start with the module and not with the callback', async () => {
		const eager = `import { lazy, Suspense } from 'react';
const loading = Promise.all([import('@schema-engine/forms-react/debugger'), import('@schema-engine/forms-react/debugger.css')]);
const FormDebugger = process.env.NODE_ENV !== 'production' ? lazy(() => loading.then(([module]) => ({ default: module.FormDebugger }))) : () => null;
export const Debug = () => (<Suspense><FormDebugger /></Suspense>);`;
		expect(await recipeProblems(eager)).toEqual([
			"the module imports '@schema-engine/forms-react/debugger' when it loads, not when the lazy callback runs",
			"the module imports '@schema-engine/forms-react/debugger.css' when it loads, not when the lazy callback runs",
		]);
	});

	test('names an import the callback leaves out', async () => {
		const noStyles = recipe.replace("import('@schema-engine/forms-react/debugger.css')", 'Promise.resolve({})');
		expect(noStyles).not.toBe(recipe);
		expect(await recipeProblems(noStyles)).toEqual([
			"the lazy callback does not import '@schema-engine/forms-react/debugger.css'",
		]);
	});

	test('names a recipe that does not render a lazy debugger in development', async () => {
		const plain = `import { Suspense } from 'react';\nexport const Debug = () => (<Suspense />);`;
		expect(await recipeProblems(plain)).toEqual(['the Debug component does not render a lazy component']);
	});

	test('names an import that starts while Debug renders, as when the stylesheet loads at render', async () => {
		const atRender = recipe
			.replace("import('@schema-engine/forms-react/debugger.css')", 'Promise.resolve({})')
			.replace(
				'export const Debug = () => (',
				"export const Debug = () => {\n\timport('@schema-engine/forms-react/debugger.css');\n\treturn (",
			)
			.replace(/\);\s*$/, ');\n};');
		expect(atRender).not.toBe(recipe);
		expect(await recipeProblems(atRender)).toEqual([
			"Debug imports '@schema-engine/forms-react/debugger.css' while it renders, not when the lazy callback runs",
			"the lazy callback does not import '@schema-engine/forms-react/debugger.css'",
		]);
	});

	test('names a debugger that no Suspense boundary of its own holds', async () => {
		const wrapped = recipe.replace(/<Suspense>/g, '<div>').replace(/<\/Suspense>/g, '</div>');
		expect(wrapped).not.toBe(recipe);
		expect(await recipeProblems(wrapped)).toEqual([
			'the debugger is not rendered under a Suspense boundary of its own',
		]);
	});

	test('names a callback that starts the stylesheet import and does not wait for it', async () => {
		const unawaited = `import { lazy, Suspense } from 'react';
const FormDebugger = process.env.NODE_ENV !== 'production' ? lazy(() => { import('@schema-engine/forms-react/debugger.css'); return import('@schema-engine/forms-react/debugger').then((module) => ({ default: module.FormDebugger })); }) : () => null;
export const Debug = () => (<Suspense><FormDebugger /></Suspense>);`;
		expect(await recipeProblems(unawaited)).toEqual([
			'the lazy callback resolves before the stylesheet import does',
		]);
	});

	test('stops a recipe that never returns', async () => {
		const loop = `export const Debug = () => { for (;;); };`;
		await expect(recipeProblems(loop)).rejects.toThrow(/timed out/);
	});
});
