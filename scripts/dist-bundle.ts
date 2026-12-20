import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { buildSync, type Plugin } from 'esbuild';
import type { BundleFixture, BundleReport } from './bundle-weight.ts';
import { codeFences, SCRIPT_LANGUAGES } from './code-fences.ts';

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
	 * Modules the bundle must hold or must not, by absolute path, read from the bundler's output graph.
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
		/**
		 * None may add a byte to the output, though the bundler may have read it.
		 *
		 * @remarks A module a barrel re-exports is read and then dropped when nothing uses it, so only this tells a module that tree shaking removed from one the bundle holds.
		 */
		readonly shakenOut?: readonly string[];
		/** Each must add bytes to the output: the positive control of {@link shakenOut}, which passes just as well on a wrong path. */
		readonly contributes?: readonly string[];
	};
}

/** What is wrong when the modules a bundle reached differ from the fixture's {@link EntryFixture.modules}. */
export function moduleProblems(
	fixture: Pick<EntryFixture, 'label' | 'modules'>,
	report: Pick<BundleReport, 'reached' | 'lazyEntries' | 'modules'>,
): string[] {
	const { label, modules } = fixture;
	const held = Object.keys(report.modules).map((module) => path.resolve(process.cwd(), module));
	return [
		...(modules?.onDemand ?? [])
			.filter((suffix) => !report.lazyEntries.includes(suffix))
			.map((suffix) => `${label}: '${suffix}' is not the entry of a chunk that loads on demand`),
		...(modules?.reached ?? [])
			.filter((suffix) => !report.reached.includes(suffix))
			.map((suffix) => `${label}: '${suffix}' is not reached`),
		...(modules?.absent ?? [])
			.filter((suffix) => report.reached.includes(suffix))
			.map((suffix) => `${label}: '${suffix}' is reached, so a production build still holds it`),
		...(modules?.shakenOut ?? [])
			.filter((suffix) => held.includes(suffix))
			.map((suffix) => `${label}: '${suffix}' adds bytes to the bundle, so it was not shaken out`),
		...(modules?.contributes ?? [])
			.filter((suffix) => !held.includes(suffix))
			.map((suffix) => `${label}: '${suffix}' adds no bytes to the bundle`),
	];
}

/**
 * The modules of zod that write a JSON Schema, which only `@schema-engine/forms/json-schema` reaches. A bundle that holds
 * one of them has the converter; `test/lib/json-schema-bundle.test.ts` of the forms package states the modules of the
 * package that write one.
 */
const JSON_SCHEMA_MODULES = ['/zod/v4/core/to-json-schema.js', '/zod/v4/core/json-schema-processors.js'];

/**
 * What is wrong when a bundle that only validates and renders a form holds a module that writes a JSON Schema. */
export function jsonSchemaModuleProblems(label: string, report: Pick<BundleReport, 'modules'>): string[] {
	return JSON_SCHEMA_MODULES.filter((suffix) =>
		Object.keys(report.modules).some((module) => module.endsWith(suffix)),
	).map(
		(suffix) =>
			`${label}: '${suffix}' has bytes in it, though nothing in it imports @schema-engine/forms/json-schema`,
	);
}

/** What is wrong when the bundle of the JSON Schema entry holds none of the modules the check looks for, so it cannot see them. */
export function jsonSchemaControlProblems(label: string, report: Pick<BundleReport, 'modules'>): string[] {
	const seen = JSON_SCHEMA_MODULES.filter((suffix) =>
		Object.keys(report.modules).some((module) => module.endsWith(suffix)),
	);
	return seen.length === JSON_SCHEMA_MODULES.length
		? []
		: [
				`${label} does not reach every module the check looks for (${seen.length} of ${JSON_SCHEMA_MODULES.length}), so the check cannot see them`,
			];
}

const DEBUGGER_PAGE = path.join(root, 'apps/docs/src/content/docs/forms-react/api-reference.mdx');
const DEBUGGER_SPECIFIER = '@schema-engine/forms-react/debugger';
const DEBUGGER_STYLES_SPECIFIER = `${DEBUGGER_SPECIFIER}.css`;

/**
 * The snippet of the forms-react page that loads the debugger on demand, as the page shows it.
 *
 * @remarks
 * Read from the page whose snippets the docs tests compile, so the fixtures bundle what a reader copies and not a
 * second copy. It throws unless exactly one snippet imports the debugger.
 */
export function debuggerRecipe(): string {
	const recipes = codeFences(readFileSync(DEBUGGER_PAGE, 'utf8')).filter(
		(fence) => SCRIPT_LANGUAGES.has(fence.lang) && fence.code.includes(`import('${DEBUGGER_SPECIFIER}')`),
	);
	if (recipes.length !== 1) {
		throw new Error(`${DEBUGGER_PAGE} has ${recipes.length} snippets that import the debugger, expected one.`);
	}
	return recipes[0]?.code ?? '';
}

const FormDebugger = (): null => null;
const SUSPENSE = Symbol('Suspense');
const EVALUATION_TIMEOUT_MS = 1000;
const LOWERED_IMPORT = /Promise\.resolve\(\)\.then\(\(\) => __toESM\(require\(("[^"]*")\)\)\)/g;

const microtasks = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

interface StubElement {
	readonly type?: unknown;
	readonly props?: { readonly children?: unknown };
}

/** The lazy component of a rendered stub tree, and whether a `Suspense` element encloses it. */
function lazyElement(node: unknown, suspended: boolean): { load: unknown; suspended: boolean } | undefined {
	if (Array.isArray(node)) {
		for (const child of node) {
			const found = lazyElement(child, suspended);
			if (found) return found;
		}
		return undefined;
	}
	if (typeof node !== 'object' || node === null) return undefined;
	const { type, props } = node as StubElement;
	if (typeof type === 'object' && type !== null && 'load' in type) return { load: type.load, suspended };
	return lazyElement(props?.children, suspended || type === SUSPENSE);
}

/**
 * What is wrong with a recipe that loads the debugger on demand, found by running its development build.
 *
 * @remarks
 * The recipe is built for development and run with stubs: `react` has a `lazy` that keeps its callback and a `Suspense`
 * marker, and the debugger and its stylesheet are modules the check serves. A bundle graph cannot tell an import that
 * runs when the module loads or when `Debug` renders from one that runs when the callback does, nor a component that
 * resolves to the wrong member or a callback that drops the stylesheet's promise, so the build runs. It expects no
 * import after the module loads or after `Debug` renders; the debugger under a `Suspense` element of the recipe; both
 * imports once the callback runs; the result pending until the stylesheet, whose import the check holds back, is
 * served; and the debugger as the resolved default.
 *
 * The recipe is source of this repository, read from a docs page, and not untrusted input: the stubs are host objects
 * given to the script's context, and the run is not a security boundary. A script that never returns is stopped by the
 * timeout of every run into the context, which makes the check fail and not hang.
 */
export async function recipeProblems(recipe: string): Promise<string[]> {
	const { outputFiles } = buildSync({
		stdin: { contents: recipe, loader: 'tsx', resolveDir: root, sourcefile: 'recipe.tsx' },
		bundle: true,
		write: false,
		format: 'cjs',
		platform: 'neutral',
		jsx: 'automatic',
		external: ['react', 'react/jsx-runtime', '@schema-engine/*'],
		loader: { '.css': 'empty' },
		supported: { 'dynamic-import': false },
		define: { 'process.env.NODE_ENV': '"development"' },
		tsconfigRaw: '{}',
		logLevel: 'silent',
	});
	const code = (outputFiles[0]?.text ?? '').replace(LOWERED_IMPORT, '__import($1)');
	const requested: string[] = [];
	const releases: (() => void)[] = [];
	const served: Record<string, unknown> = {
		[DEBUGGER_SPECIFIER]: { __esModule: true, FormDebugger },
		[DEBUGGER_STYLES_SPECIFIER]: { __esModule: true },
	};
	const required: Record<string, unknown> = {
		react: { lazy: (load: unknown) => ({ load }), Suspense: SUSPENSE },
		'react/jsx-runtime': {
			jsx: (type: unknown, props: unknown) => ({ type, props }),
			jsxs: (type: unknown, props: unknown) => ({ type, props }),
		},
	};
	const mod: { exports: Record<string, unknown> } = { exports: {} };
	const sandbox: Record<string, unknown> = {
		module: mod,
		exports: mod.exports,
		require: (id: string): unknown => {
			if (!(id in required)) throw new Error(`The recipe requires '${id}', which the check does not provide.`);
			return required[id];
		},
		__import: (id: string): Promise<unknown> => {
			requested.push(id);
			if (!(id in served)) throw new Error(`The recipe imports '${id}', which the check does not provide.`);
			if (id !== DEBUGGER_STYLES_SPECIFIER) return Promise.resolve(served[id]);
			return new Promise((resolve) => releases.push(() => resolve(served[id])));
		},
	};
	const context = vm.createContext(sandbox);
	const run = (source: string): unknown => vm.runInContext(source, context, { timeout: EVALUATION_TIMEOUT_MS });
	const call = (fn: unknown): unknown => {
		sandbox['__call'] = fn;
		return run('__call()');
	};
	const imports = [DEBUGGER_SPECIFIER, DEBUGGER_STYLES_SPECIFIER];
	const drain = (): string[] => {
		const started = imports.filter((specifier) => requested.includes(specifier));
		requested.length = 0;
		return started;
	};

	run(code);
	await microtasks();
	const atLoad = drain();
	const problems = atLoad.map(
		(specifier) => `the module imports '${specifier}' when it loads, not when the lazy callback runs`,
	);
	const debug = mod.exports['Debug'];
	if (typeof debug !== 'function') return [...problems, 'the Debug component does not render a lazy component'];
	const tree = call(debug);
	await microtasks();
	problems.push(
		...drain().map((specifier) => `Debug imports '${specifier}' while it renders, not when the lazy callback runs`),
	);
	const lazy = lazyElement(tree, false);
	if (typeof lazy?.load !== 'function') return [...problems, 'the Debug component does not render a lazy component'];
	if (!lazy.suspended) problems.push('the debugger is not rendered under a Suspense boundary of its own');

	const pending = call(lazy.load) as Promise<{ default?: unknown }>;
	let result: { default?: unknown } | undefined;
	void pending.then((value) => {
		result = value;
	});
	await microtasks();
	const inCallback = drain();
	for (const specifier of imports) {
		if (!inCallback.includes(specifier) && !atLoad.includes(specifier)) {
			problems.push(`the lazy callback does not import '${specifier}'`);
		}
	}
	if (inCallback.includes(DEBUGGER_STYLES_SPECIFIER) && result !== undefined) {
		problems.push('the lazy callback resolves before the stylesheet import does');
	}
	for (const release of releases) release();
	await microtasks();
	if (result === undefined) problems.push('the lazy callback does not resolve once its imports do');
	else if (result.default !== FormDebugger) {
		problems.push('the lazy callback resolves a default that is not FormDebugger');
	}
	return problems;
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
 * debugger fixtures bundle the snippet of the forms-react page ({@link debuggerRecipe}) for development and for
 * production. They state what the output graph holds, by absolute path, so a budget cannot pass after the debugger is
 * gone or swapped: in development the published debugger must be the entry of a chunk that loads on demand and its
 * published stylesheet must be reached, and in production neither it, nor its stylesheet, nor their sources may be.
 * What a graph cannot tell, when each import runs and what the component resolves to, {@link recipeProblems} runs.
 */
export function appFixtures(): EntryFixture[] {
	const radiant = path.join(packagesDirectory, 'forms-radiant/dist');
	const radiantUi = (entry: string): string =>
		path.join(root, 'node_modules/@ecopages/radiant-ui/dist/components/ui', entry, 'index.js');
	const react = path.join(packagesDirectory, 'forms-react');
	const radiantApp = (
		label: string,
		imports: string,
		elements: string,
		{ recipes, modules }: { readonly recipes?: string; readonly modules?: EntryFixture['modules'] } = {},
	): EntryFixture => ({
		label,
		contents: `import { createFormEngine } from '@schema-engine/forms';\nimport { FormRenderer${recipes === undefined ? '' : `, ${recipes}`} } from ${JSON.stringify(`${radiant}/index.js`)};\n${imports}\nconsole.log(createFormEngine({ elements: ${elements}${recipes === undefined ? '' : `, recipes: [${recipes}]`} }), FormRenderer);`,
		resolveDir: radiant,
		splitting: true,
		reachesZod: true,
		modules,
	});
	const recipeModules = (...names: readonly string[]): string[] =>
		names.map((name) => path.join(radiant, `${name}.js`));
	const blocks = ['step-header', 'minimal-progress', 'step-indicators', 'wizard-actions', 'form-actions'].map(
		(block) => `components/blocks/${block}`,
	);
	const recipeFiles = [
		'card',
		'split-screen',
		'hero-background',
		'bare-controls',
		'wizard',
		'sidebar-wizard',
		'card-wizard',
		'hero-wizard',
		'split-screen-wizard',
	].map((recipe) => `recipes/${recipe}`);
	const reactApp = (
		label: string,
		uses: string,
		{
			before = '',
			...options
		}: Pick<EntryFixture, 'splitting' | 'define' | 'modules' | 'tsconfigRaw' | 'plugins'> & {
			readonly before?: string;
		} = {},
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
	const debuggerFiles = {
		js: path.join(react, 'dist/debugger.js'),
		css: path.join(react, 'dist/debugger.css'),
		sources: [
			'src/debugger.ts',
			'src/components/form-debugger/form-debugger.tsx',
			'src/components/form-debugger/form-debugger.css',
		].map((file) => path.join(react, file)),
	};
	for (const file of [debuggerFiles.js, debuggerFiles.css, ...debuggerFiles.sources]) {
		if (!existsSync(file))
			throw new Error(`${file} is a module the debugger fixtures name, and it does not exist.`);
	}
	const debuggerApp = (label: string, environment: 'development' | 'production', modules: EntryFixture['modules']) =>
		reactApp(label, 'engine, FormRenderer, Debug', {
			before: `import { Debug } from '${RECIPE_SCHEME}debug.tsx';`,
			plugins: [recipeFile(debuggerRecipe(), react)],
			splitting: true,
			define: { 'process.env.NODE_ENV': JSON.stringify(environment) },
			tsconfigRaw: '{"compilerOptions":{"jsx":"react-jsx"}}',
			modules,
		});
	const registrations = JSON.stringify(`${radiant}/registrations/elements.js`);
	return [
		radiantApp(
			'radiant app: input, select, submit',
			`import { InputElementRegistration, SelectElementRegistration, SubmitButtonElementRegistration } from ${registrations};`,
			'[InputElementRegistration, SelectElementRegistration, SubmitButtonElementRegistration]',
			{
				modules: {
					shakenOut: recipeModules(
						'components/shells/shells',
						...blocks,
						'recipes/define-recipe',
						...recipeFiles,
					),
				},
			},
		),
		radiantApp(
			'radiant app: input, select, submit, wizard recipe',
			`import { InputElementRegistration, SelectElementRegistration, SubmitButtonElementRegistration } from ${registrations};`,
			'[InputElementRegistration, SelectElementRegistration, SubmitButtonElementRegistration]',
			{
				recipes: 'WizardRecipe',
				modules: {
					contributes: recipeModules(
						'recipes/wizard',
						'components/blocks/step-header',
						'components/shells/shells',
					),
					shakenOut: recipeModules(
						'components/blocks/minimal-progress',
						'components/blocks/form-actions',
						...recipeFiles.filter((recipe) => recipe !== 'recipes/wizard'),
					),
				},
			},
		),
		{
			label: 'radiant app: checkbox without a group',
			contents: `import { createFormEngine } from '@schema-engine/forms';\nimport { CheckboxElementRegistration } from ${JSON.stringify(`${radiant}/elements/inputs/form-checkbox.registration.js`)};\nconsole.log(createFormEngine({ elements: [CheckboxElementRegistration] }));`,
			resolveDir: radiant,
			reachesZod: true,
			modules: {
				absent: [radiantUi('checkbox-group'), path.join(radiant, 'elements/inputs/form-checkbox-group.js')],
			},
		},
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
		debuggerApp('react app: FormDebugger loaded with import()', 'development', {
			onDemand: [debuggerFiles.js],
			reached: [debuggerFiles.css],
		}),
		debuggerApp('react app: FormDebugger behind a production check', 'production', {
			absent: [debuggerFiles.js, debuggerFiles.css, ...debuggerFiles.sources],
		}),
	];
}

const RECIPE_SCHEME = 'recipe:';

/** Serves a docs snippet as a TSX file named `recipe:<name>`, with the imports it writes resolved from `resolveDir`. */
function recipeFile(code: string, resolveDir: string): Plugin {
	return {
		name: 'recipe-file',
		setup(api) {
			api.onResolve({ filter: /^recipe:/ }, (args) => ({
				path: args.path.slice(RECIPE_SCHEME.length),
				namespace: 'recipe',
			}));
			api.onLoad({ filter: /.*/, namespace: 'recipe' }, () => ({ contents: code, loader: 'tsx', resolveDir }));
		},
	};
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
