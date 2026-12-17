import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build, type Plugin } from 'esbuild';
import { describe, expect, test } from 'vitest';

const packagesDirectory = resolve(import.meta.dirname, '../../..');
const formsDirectory = join(packagesDirectory, 'forms');

/**
 * Points every import of `@schema-engine/forms` and its subpaths at the package's source, so the bundle
 * reflects the working tree and not a `dist` that `build:lib` rebuilds.
 */
function formsSourcePlugin(): Plugin {
	const manifest = JSON.parse(readFileSync(join(formsDirectory, 'package.json'), 'utf8')) as {
		exports: Record<string, { import?: string } | undefined>;
	};
	return {
		name: 'forms-source',
		setup(api) {
			api.onResolve({ filter: /^@schema-engine\/forms(\/|$)/ }, (args) => {
				const subpath = args.path.replace('@schema-engine/forms', '.');
				const target = manifest.exports[subpath]?.import;
				if (!target) return { errors: [{ text: `forms exports no ${subpath}` }] };
				return { path: join(formsDirectory, target.replace(/^\.\/dist\//, 'src/').replace(/\.js$/, '.ts')) };
			});
		},
	};
}

/**
 * The bytes zod's locale modules contribute to a minified browser bundle of the entry.
 *
 * @remarks
 * Sums `bytesInOutput` over the output's inputs. The metafile's top-level `inputs` lists a module that
 * was reached and then shaken out, so it cannot tell a locale that ships from one that does not.
 */
async function localeBytes(entry: string, contents: string): Promise<number> {
	const result = await build({
		stdin: { contents, resolveDir: join(packagesDirectory, entry), sourcefile: 'app.ts' },
		bundle: true,
		write: false,
		metafile: true,
		minify: true,
		format: 'esm',
		platform: 'browser',
		logLevel: 'silent',
		loader: { '.css': 'empty' },
		plugins: [formsSourcePlugin()],
	});
	return Object.values(result.metafile.outputs)
		.flatMap((output) => Object.entries(output.inputs))
		.filter(([input]) => input.includes('zod/v4/locales/'))
		.reduce((total, [, { bytesInOutput }]) => total + bytesInOutput, 0);
}

const source = (...segments: string[]): string => JSON.stringify(join(packagesDirectory, ...segments));

const roots = [
	{
		name: 'createFormEngine',
		entry: 'forms',
		contents: `import { createFormEngine } from ${source('forms/src/index.ts')}; console.log(createFormEngine);`,
	},
	{
		name: 'createFormRuntime',
		entry: 'forms',
		contents: `import { createFormRuntime } from ${source('forms/src/index.ts')}; console.log(createFormRuntime);`,
	},
	{
		name: '@schema-engine/forms/state-container',
		entry: 'forms',
		contents: `export * from ${source('forms/src/state-container/index.ts')};`,
	},
	{
		name: '@schema-engine/forms-react',
		entry: 'forms-react',
		contents: `export * from ${source('forms-react/src/index.ts')};`,
	},
	{
		name: '@schema-engine/forms-radiant',
		entry: 'forms-radiant',
		contents: `export * from ${source('forms-radiant/src/index.ts')};`,
	},
];

/**
 * A bundler keeps a whole namespace once one member is read as a value, and zod's `core` namespace
 * re-exports every locale. The engine reads `core` members only through named imports from `zod/v4/core`.
 */
describe('a browser bundle of a forms entry holds no zod locale', () => {
	test.each(roots)('$name', async ({ entry, contents }) => {
		expect(await localeBytes(entry, contents)).toBe(0);
	});
});
