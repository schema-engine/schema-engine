import { join, resolve } from 'node:path';
import { measureBundle } from '@schema-engine/scripts/bundle-weight';
import type { Plugin } from 'esbuild';
import { describe, expect, test } from 'vitest';

const packagesDirectory = resolve(import.meta.dirname, '../../..');
const formsDirectory = join(packagesDirectory, 'forms');

/** Points `@schema-engine/layout` at its source, so the report names the layout modules a bundle holds. */
const layoutSource: Plugin = {
	name: 'layout-source',
	setup(api) {
		api.onResolve({ filter: /^@schema-engine\/layout$/ }, () => ({
			path: join(packagesDirectory, 'layout/src/index.ts'),
		}));
	},
};

const source = (...segments: string[]): string => JSON.stringify(join(formsDirectory, 'src', ...segments));

/** Zod's JSON Schema converter, which `z.toJSONSchema` reaches. */
const CONVERTER = ['/zod/v4/core/to-json-schema.js', '/zod/v4/core/json-schema-processors.js'];

/** The modules of the package that write a JSON Schema or the authoring text, which only `@schema-engine/forms/json-schema` reaches. */
const EXPORT_MODULES = [
	'src/json-schema/index.ts',
	'src/json-schema/engine-schema-artifacts.ts',
	'src/json-schema/submission-json-schema.ts',
	'src/engine/schema-artifacts.ts',
	'src/engine/child-slots.ts',
	'src/lib/authoring-catalog.ts',
	'src/lib/export-schema.ts',
	'src/lib/exported-action-envelope.ts',
	'src/lib/exported-recipe-view.ts',
	'src/lib/exported-rules.ts',
	'src/lib/hoist-repeated-subschemas.ts',
	'src/lib/value-json-schema.ts',
	'src/lib/zod-json-schema.ts',
];

const held = (modules: Record<string, number>, suffixes: readonly string[]): string[] =>
	suffixes.filter((suffix) => Object.keys(modules).some((module) => module.endsWith(suffix)));

const bundle = (label: string, contents: string) =>
	measureBundle({ label, contents, resolveDir: formsDirectory, plugins: [layoutSource] });

/**
 * The JSON Schema export is functions of an entry of its own, since a bundler cannot drop a method of the engine class.
 * An app that creates an engine, validates a form and renders it holds neither Zod's converter nor a module that writes
 * a schema.
 */
describe('a bundle that validates and renders a form holds no JSON Schema export', () => {
	test.each([
		['createFormEngine', `import { createFormEngine } from ${source('index.ts')}; console.log(createFormEngine);`],
		[
			'createFormEngine and createFormRuntime',
			`import { createFormEngine, createFormRuntime } from ${source('index.ts')}; console.log(createFormEngine, createFormRuntime);`,
		],
		[
			'formDataValues and validateFormValues',
			`import { formDataValues, validateFormValues } from ${source('index.ts')}; console.log(formDataValues, validateFormValues);`,
		],
		['the whole root entry', `export * from ${source('index.ts')};`],
		['@schema-engine/forms/state-container', `export * from ${source('state-container/index.ts')};`],
		['@schema-engine/forms/browser', `export * from ${source('browser/index.ts')};`],
	])('%s', async (name, contents) => {
		const report = await bundle(name, contents);
		expect(report.minified).toBeGreaterThan(0);
		expect(held(report.modules, CONVERTER)).toEqual([]);
		expect(held(report.modules, EXPORT_MODULES)).toEqual([]);
	});

	test('the JSON Schema entry holds them, so the measurement can see them', async () => {
		const report = await bundle(
			'generateFormConfigSchema',
			`import { generateFormConfigSchema } from ${source('json-schema/index.ts')}; console.log(generateFormConfigSchema);`,
		);
		expect(held(report.modules, CONVERTER)).toEqual(CONVERTER);
		expect(held(report.modules, EXPORT_MODULES)).toContain('src/lib/export-schema.ts');
	});

	test('so does an app that adds the JSON Schema of a submission', async () => {
		const report = await bundle(
			'withJsonSchema',
			`import { createFormEngine } from ${source('index.ts')}; import { withJsonSchema } from ${source('json-schema/index.ts')}; console.log(createFormEngine, withJsonSchema);`,
		);
		expect(held(report.modules, CONVERTER)).toEqual(CONVERTER);
	});
});
