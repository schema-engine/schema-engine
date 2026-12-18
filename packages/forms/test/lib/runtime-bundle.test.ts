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

/**
 * The modules that define the schema of an authored form: the element and constraint schemas, the rule schemas and
 * layout's grid schemas.
 *
 * @remarks
 * Their top-level `z.object(...)` calls cannot be shaken out, so one import of a value from such a module bundles
 * all of it. A runtime holds the values of a form, not its authored shape, so it reaches none of them.
 */
const AUTHORING_SCHEMA_MODULES = [
	'src/schemas/base-field.ts',
	'src/schemas/html-attributes.ts',
	'src/schemas/validation/types.ts',
	'src/schemas/element-children.ts',
	'layout/src/schemas/grid.ts',
];

/**
 * An entry that runs a form and never checks one: the form runtime, the state container and the browser tools read
 * the values and the constraints of a form, not the schema an author writes it against.
 */
describe('a bundle that runs a form holds none of the schemas that describe an authored form', () => {
	test.each([
		[
			'createFormRuntime',
			`import { createFormRuntime } from ${source('index.ts')}; console.log(createFormRuntime);`,
		],
		['@schema-engine/forms/state-container', `export * from ${source('state-container/index.ts')};`],
		['@schema-engine/forms/browser', `export * from ${source('browser/index.ts')};`],
	])('%s', async (name, contents) => {
		const report = await measureBundle({
			label: name,
			contents,
			resolveDir: formsDirectory,
			plugins: [layoutSource],
		});
		expect(report.minified).toBeGreaterThan(0);
		const held = Object.keys(report.modules).filter((module) =>
			AUTHORING_SCHEMA_MODULES.some((schemaModule) => module.endsWith(schemaModule)),
		);
		expect(held).toEqual([]);
	});

	test('createFormEngine holds them, so the measurement can see them', async () => {
		const report = await measureBundle({
			label: 'createFormEngine',
			contents: `import { createFormEngine } from ${source('index.ts')}; console.log(createFormEngine);`,
			resolveDir: formsDirectory,
			plugins: [layoutSource],
		});
		const held = AUTHORING_SCHEMA_MODULES.filter((schemaModule) =>
			Object.keys(report.modules).some((module) => module.endsWith(schemaModule)),
		);
		expect(held).toEqual(
			AUTHORING_SCHEMA_MODULES.filter((schemaModule) => !schemaModule.endsWith('element-children.ts')),
		);
	});

	test('an app that imports a container element holds the child schema, so the measurement can see it', async () => {
		const report = await measureBundle({
			label: 'default-elements',
			contents: `export * from ${source('default-elements/index.ts')};`,
			resolveDir: formsDirectory,
			plugins: [layoutSource],
		});
		expect(Object.keys(report.modules).some((module) => module.endsWith('src/schemas/element-children.ts'))).toBe(
			true,
		);
	});
});
