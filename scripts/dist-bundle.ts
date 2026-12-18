import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'esbuild';
import type { BundleFixture, BundleReport } from './bundle-weight.ts';
import { codeFences } from './code-fences.ts';

const root = path.resolve(import.meta.dirname, '..');
const packagesDirectory = path.join(root, 'packages');

/**
 * The names an app imports from an entry instead of the whole of it, by entry.
 *
 * @remarks
 * A bundler keeps what a named import reaches and drops the rest, so a name an app imports can pull in a
 * namespace that a re-export of the whole entry would keep anyway. Both are bundled, since a regression can
 * show in one and not in the other. The one contract of `default-elements` is the guard that an app which imports one
 * contract does not bundle the schemas of the others.
 */
const NAMED_IMPORTS: Readonly<Record<string, readonly string[]>> = {
	'@schema-engine/forms': ['createFormEngine', 'createFormRuntime'],
	'@schema-engine/forms/default-elements': ['InputElementContract'],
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
	/**
	 * Modules the bundle must hold or must not, by the end of their path, read from the bundler's output graph.
	 *
	 * @remarks
	 * A budget on a bundle that no longer holds the module it measures passes, so a fixture that measures one states
	 * what it reaches: sizes cannot tell the module from another of the same weight, and a stylesheet weighs nothing.
	 */
	readonly modules?: {
		/** Each must be the entry of a chunk that loads on demand. */
		readonly onDemand?: readonly string[];
		/** Each must be reached. */
		readonly reached?: readonly string[];
		/** None may be reached. */
		readonly absent?: readonly string[];
	};
}

const holds = (paths: readonly string[], suffix: string): boolean => paths.some((entry) => entry.endsWith(suffix));

/** What is wrong when the modules a bundle reached differ from the fixture's {@link EntryFixture.modules}. */
export function moduleProblems(
	fixture: Pick<EntryFixture, 'label' | 'modules'>,
	report: Pick<BundleReport, 'reached' | 'lazyEntries'>,
): string[] {
	const { label, modules } = fixture;
	return [
		...(modules?.onDemand ?? [])
			.filter((suffix) => !holds(report.lazyEntries, suffix))
			.map((suffix) => `${label}: '${suffix}' is not the entry of a chunk that loads on demand`),
		...(modules?.reached ?? [])
			.filter((suffix) => !holds(report.reached, suffix))
			.map((suffix) => `${label}: '${suffix}' is not reached`),
		...(modules?.absent ?? [])
			.filter((suffix) => holds(report.reached, suffix))
			.map((suffix) => `${label}: '${suffix}' is reached, so a production build still holds it`),
	];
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
			const names = NAMED_IMPORTS[specifier];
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
 *
 * Every figure is JavaScript: a stylesheet is not measured (an `import()` of one bundles as an empty module). The two
 * debugger fixtures bundle the recipe of the docs, one source, for development and for production. They state what the
 * output graph holds, so a budget cannot pass after the debugger is gone or swapped: in development the debugger entry
 * must be a chunk that loads on demand and its stylesheet must be reached, and in production neither may be reached.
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
	const reactApp = (
		label: string,
		uses: string,
		{
			before = '',
			...options
		}: Pick<EntryFixture, 'splitting' | 'define' | 'modules' | 'tsconfigRaw'> & { readonly before?: string } = {},
	): EntryFixture => ({
		label,
		contents: `import { createFormEngine } from '@schema-engine/forms';
import { InputElementContract, SelectElementContract, SubmitButtonElementContract } from '@schema-engine/forms/default-elements';
import { FormRenderer } from ${JSON.stringify(`${react}/dist/index.js`)};
${before}
const render = () => null;
const engine = createFormEngine({ elements: [{ ...InputElementContract, render }, { ...SelectElementContract, render }, { ...SubmitButtonElementContract, render }] });
console.log(${uses});`,
		resolveDir: react,
		external: ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/*'],
		reachesZod: true,
		...options,
	});
	const debuggerRecipe = `import { lazy } from 'react';
const FormDebugger =
	process.env.NODE_ENV !== 'production'
		? lazy(() =>
				Promise.all([
					import('@schema-engine/forms-react/debugger'),
					import('@schema-engine/forms-react/debugger.css'),
				]).then(([module]) => ({ default: module.FormDebugger })),
			)
		: () => null;`;
	const debuggerModules = ['forms-react/dist/debugger.js', 'forms-react/dist/debugger.css'] as const;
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
		reactApp('react app: FormDebugger loaded with import()', 'engine, FormRenderer, FormDebugger', {
			before: debuggerRecipe,
			splitting: true,
			define: { 'process.env.NODE_ENV': '"development"' },
			tsconfigRaw: '{}',
			modules: { onDemand: [debuggerModules[0]], reached: [debuggerModules[1]] },
		}),
		reactApp('react app: FormDebugger behind a production check', 'engine, FormRenderer, FormDebugger', {
			before: debuggerRecipe,
			splitting: true,
			define: { 'process.env.NODE_ENV': '"production"' },
			tsconfigRaw: '{}',
			modules: { absent: debuggerModules },
		}),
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

/**
 * What stops a budget from guarding anything: a label that no bundle has, or that more than one has.
 *
 * @remarks
 * A budget is joined to its bundle by the label the fixture prints, so renaming a fixture would leave its budget
 * unmatched and the bundle unchecked.
 */
export function budgetLabelProblems(budgetLabels: Iterable<string>, reportLabels: readonly string[]): string[] {
	return [...budgetLabels].flatMap((label) => {
		const matches = reportLabels.filter((reported) => reported === label).length;
		if (matches === 0) return [`the budget '${label}' matches no bundle: a fixture was renamed or removed`];
		return matches === 1 ? [] : [`the budget '${label}' matches ${matches} bundles`];
	});
}
