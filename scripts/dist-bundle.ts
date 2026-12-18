import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'esbuild';
import type { BundleFixture } from './bundle-weight.ts';
import { codeFences } from './code-fences.ts';

const root = path.resolve(import.meta.dirname, '..');
const packagesDirectory = path.join(root, 'packages');

/**
 * The names an app imports from an entry instead of the whole of it, by entry.
 *
 * @remarks
 * A bundler keeps what a named import reaches and drops the rest, so a name an app imports can pull in a
 * namespace that a re-export of the whole entry would keep anyway. Both are bundled, since a regression can
 * show in one and not in the other.
 */
const NAMED_IMPORTS: Readonly<Record<string, readonly string[]>> = {
	'@schema-engine/forms': ['createFormEngine', 'createFormRuntime'],
};

/**
 * The entries whose bundle must hold zod, which they read through `zod/mini` or `zod/v4/core`.
 *
 * @remarks
 * A bundle that holds no zod cannot show a locale, so an entry listed here fails when zod stops reaching its
 * output, as it does when the build leaves zod external. The other entries bundle without zod today and are not
 * required to.
 */
const REACHES_ZOD = new Set([
	'@schema-engine/forms',
	'@schema-engine/forms-react',
	'@schema-engine/forms-radiant',
	'@schema-engine/layout',
]);

/**
 * The entries that load code with a dynamic `import()`, bundled with splitting so a lazy module stays a chunk of its own.
 *
 * @remarks
 * Without splitting a bundler inlines every dynamic import behind a lazy wrapper that keeps the namespaces it reads
 * whole, so such an entry would report a size and a zod locale that no app that splits holds.
 */
const LOADS_ON_DEMAND = new Set(['@schema-engine/forms-radiant/registrations/lazy']);

/** The page whose snippets the quick-start fixture bundles. */
const QUICK_START = path.join(root, 'apps/docs/src/content/docs/schema-engine/quick-start.mdx');

export interface EntryFixture extends BundleFixture {
	readonly reachesZod: boolean;
}

function builtEntries(packageDirectory: string): { name: string; specifier: string; file: string }[] {
	const manifest = JSON.parse(readFileSync(path.join(packageDirectory, 'package.json'), 'utf8')) as {
		name: string;
		exports?: Record<string, string | { import?: string }>;
	};
	return Object.entries(manifest.exports ?? {}).flatMap(([key, target]) => {
		const file = typeof target === 'string' ? target : target.import;
		if (file === undefined || !/^\.\/dist\/.+\.js$/.test(file)) return [];
		return [
			{
				name: manifest.name,
				specifier: key === '.' ? manifest.name : `${manifest.name}${key.slice(1)}`,
				file: path.join(packageDirectory, file),
			},
		];
	});
}

/**
 * The fixtures of every public entry of every built package: a re-export of the whole entry and, where an app imports
 * names from it, those names.
 */
export function entryFixtures(): EntryFixture[] {
	return readdirSync(packagesDirectory)
		.toSorted()
		.flatMap((directory) => builtEntries(path.join(packagesDirectory, directory)))
		.flatMap(({ name, specifier, file }) => {
			const resolveDir = path.dirname(file);
			const quoted = JSON.stringify(file);
			const isRoot = specifier === name;
			const reachesZod = isRoot && REACHES_ZOD.has(name);
			const names = isRoot ? NAMED_IMPORTS[name] : undefined;
			const named = names
				? [
						{
							label: `${specifier} { ${names.join(', ')} }`,
							contents: `import { ${names.join(', ')} } from ${quoted}; console.log(${names.join(', ')});`,
							resolveDir,
							reachesZod,
						},
					]
				: [];
			return [
				...named,
				{
					label: `${specifier} (all)`,
					contents: `export * from ${quoted};`,
					resolveDir,
					splitting: LOADS_ON_DEMAND.has(specifier),
					reachesZod,
				},
			];
		});
}

/**
 * The apps a user writes, bundled from `dist` as they bundle them: the first-load figure that a form with the
 * elements it renders ships, and the figure of the same form in React.
 *
 * @remarks
 * React is left external, as the page supplies it. The React fixture is a reference for the floor of the engine and
 * the renderer: its elements render nothing, so it holds none of the widget code a real React form carries. The
 * Radiant fixtures and the React fixture that loads `FormDebugger` with `import()` split there, so `minified` is what
 * loads first and `totalMinified` what loads once the lazy module has been used; compressed sizes are each chunk
 * compressed on its own.
 */
export function appFixtures(): EntryFixture[] {
	const radiant = path.join(packagesDirectory, 'forms-radiant/dist');
	const react = path.join(packagesDirectory, 'forms-react');
	const radiantApp = (label: string, imports: string, elements: string, splitting = true): EntryFixture => ({
		label,
		contents: `import { createRadiantFormEngine, FormRenderer } from ${JSON.stringify(`${radiant}/index.js`)};\n${imports}\nconsole.log(createRadiantFormEngine({ elements: ${elements} }), FormRenderer);`,
		resolveDir: radiant,
		splitting,
		reachesZod: true,
	});
	const reactApp = (label: string, uses: string, splitting = false): EntryFixture => ({
		label,
		contents: `import { createFormEngine } from '@schema-engine/forms';
import { InputElementContract, SelectElementContract, SubmitButtonElementContract } from '@schema-engine/forms/default-elements';
import { FormRenderer } from ${JSON.stringify(`${react}/dist/index.js`)};
const render = () => null;
const engine = createFormEngine({ elements: [{ ...InputElementContract, render }, { ...SelectElementContract, render }, { ...SubmitButtonElementContract, render }] });
console.log(${uses});`,
		resolveDir: react,
		external: ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/*'],
		splitting,
		reachesZod: true,
	});
	const registrations = JSON.stringify(`${radiant}/registrations/elements.js`);
	return [
		radiantApp(
			'radiant app: input, select, submit',
			`import { InputElementRegistration, SelectElementRegistration, SubmitButtonElementRegistration } from ${registrations};`,
			'[InputElementRegistration, SelectElementRegistration, SubmitButtonElementRegistration]',
		),
		radiantApp(
			'radiant app: lazySchemaFormRegistrations',
			`import { lazySchemaFormRegistrations } from ${JSON.stringify(`${radiant}/registrations/lazy.js`)};`,
			'lazySchemaFormRegistrations',
		),
		radiantApp(
			'radiant app: schemaFormRegistrations',
			`import { schemaFormRegistrations } from ${JSON.stringify(`${radiant}/index.js`)};`,
			'schemaFormRegistrations',
		),
		reactApp('react app: input, select, submit (engine and renderer, no widget code)', 'engine, FormRenderer'),
		reactApp(
			'react app: FormDebugger loaded with import()',
			`engine, FormRenderer, () => import(${JSON.stringify(`${react}/dist/debugger.js`)})`,
			true,
		),
	];
}

const SNIPPET_SCHEME = 'quick-start:';

/**
 * Serves the titled snippets of the quick start as the files an app would have, so `main.ts` bundles with the
 * `./actions` and `./components` it imports.
 *
 * @remarks
 * Only an import written in a snippet resolves to a snippet. A relative import of a package that the snippets
 * import keeps its own files.
 */
function quickStartFiles(files: ReadonlyMap<string, string>): Plugin {
	return {
		name: 'quick-start-files',
		setup(api) {
			api.onResolve({ filter: /^quick-start:/ }, (args) => ({
				path: args.path.slice(SNIPPET_SCHEME.length),
				namespace: 'quick-start',
			}));
			api.onResolve({ filter: /^\.\// }, (args) => {
				if (args.namespace !== 'quick-start') return undefined;
				const name = [args.path.slice(2), `${args.path.slice(2)}.ts`].find((candidate) => files.has(candidate));
				return name === undefined ? undefined : { path: name, namespace: 'quick-start' };
			});
			api.onLoad({ filter: /.*/, namespace: 'quick-start' }, (args) => ({
				contents: files.get(args.path) ?? '',
				loader: 'ts',
				resolveDir: path.join(root, 'apps/docs'),
			}));
		},
	};
}

/**
 * The fixture of the quick start: its `main.ts`, bundled with the other files the page shows.
 *
 * @remarks
 * Read from the page, so an import it adds is bundled. The page no longer calls `z.config`, so this fixture reports
 * what the quick start weighs and does not decide anything on its own: the locale assertion is the control of
 * `localeControl`, which proves a locale would show in a bundle like this one. It throws when the page has no
 * `main.ts` snippet, so a renamed title cannot leave the fixture empty.
 */
export function quickStartFixture(): EntryFixture {
	const files = new Map(
		codeFences(readFileSync(QUICK_START, 'utf8')).flatMap((fence) => {
			const title = /title="([^"]+)"/.exec(fence.meta)?.[1];
			return title === undefined ? [] : [[title, fence.code] as const];
		}),
	);
	if (!files.has('main.ts')) throw new Error(`${QUICK_START} has no snippet titled main.ts.`);
	return {
		label: 'quick start (main.ts)',
		contents: `export * from '${SNIPPET_SCHEME}main.ts';`,
		resolveDir: path.join(root, 'apps/docs'),
		plugins: [quickStartFiles(files)],
		reachesZod: true,
	};
}

/**
 * The most a bundle of `createFormEngine` alone may weigh, minified, in kilobytes.
 *
 * @remarks
 * An application with no derivations bundles none of the code that parses, checks and runs them, so this is the weight
 * of the engine and its wiring for derivations, which is what an engine without any carries. Raise it for a change that
 * makes the engine more capable, not to fit derivation code that reached it.
 */
export const DERIVATION_FREE_ENGINE_BUDGET_KB = 209;

/**
 * What an application that imports `createFormEngine` writes with and without `defineDerivation`.
 *
 * @remarks
 * The first holds no derivation code and has a budget; the control that imports `defineDerivation` must hold it, which
 * proves the check can see it.
 */
export function derivationFixtures(): { readonly free: EntryFixture[]; readonly control: EntryFixture } {
	const file = path.join(packagesDirectory, 'forms/dist/index.js');
	const resolveDir = path.dirname(file);
	const quoted = JSON.stringify(file);
	const fixture = (label: string, names: string): EntryFixture => ({
		label,
		contents: `import { ${names} } from ${quoted}; console.log(${names});`,
		resolveDir,
		reachesZod: true,
	});
	return {
		free: [
			fixture('@schema-engine/forms { createFormEngine } (no derivations)', 'createFormEngine'),
			fixture('@schema-engine/forms { createFormRuntime } (no derivations)', 'createFormRuntime'),
		],
		control: fixture(
			'@schema-engine/forms { createFormEngine, defineDerivation }',
			'createFormEngine, defineDerivation',
		),
	};
}
