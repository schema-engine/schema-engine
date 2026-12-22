import { isAbsolute, join, relative, sep } from 'node:path';

/**
 * The version of the shadcn CLI every run of the registry install check uses, for the app it creates and for the
 * registry it builds.
 *
 * @remarks
 * It pins the CLI, not what the CLI fetches: the app's base components (`button`, `popover`, `calendar`) come live from
 * shadcn's registry, so a run can turn red with no change here, and that means shadcn changed. To move the CLI, bump it
 * here (the workflow reads it from the script), run `pnpm check:registry-install -- --base <base>` for each base, and
 * record in the pull request what the new CLI broke. The cache keys of the workflow include it.
 */
export const SHADCN_VERSION = '4.24.1';

/**
 * The version of Playwright the smoke test installs, so a browser the cache holds stays the one the run asks for.
 *
 * @remarks
 * `@vitest/browser-playwright` only peers `playwright`, so left alone the app takes the newest. Bump it with the Vitest
 * versions of the workspace; the browser cache of the workflow is keyed on it.
 */
export const PLAYWRIGHT_VERSION = '1.66.1';

/** The shadcn preset the app is created with; any preset works, this one only has to exist in {@link SHADCN_VERSION}. */
export const SHADCN_PRESET = 'nova';

/** The workspace packages an app takes from the checkout, packed, in place of the published ones. */
export const PACKED_PACKAGES = ['actions', 'forms', 'forms-react', 'layout', 'registry'] as const;

/** The packages the smoke test adds to the app, which the app of a fresh shadcn setup does not have. */
export const SMOKE_PACKAGES = [
	'vitest',
	'@vitest/browser',
	'@vitest/browser-playwright',
	'@testing-library/react',
	'@testing-library/dom',
] as const;

/** The three bases of shadcn the registry ports, by the id of `shadcn init --base`. */
export interface Base {
	/** The value of `--base` and of the flag `--base` of the check. */
	id: 'base' | 'radix' | 'aria';
	/** The name suffix of the items of this base in `registry.json`. */
	suffix: '' | '-radix' | '-aria';
}

export const BASES: readonly Base[] = [
	{ id: 'base', suffix: '' },
	{ id: 'radix', suffix: '-radix' },
	{ id: 'aria', suffix: '-aria' },
];

/** The registry items an app adds for a base: the aggregate of the fields and the aggregate of the recipes. */
export function itemsOf(base: Base): string[] {
	return [`schema-form${base.suffix}`, `schema-engine-form-recipes${base.suffix}`];
}

/** Where the registry items come from. */
export type Source = 'checkout' | 'published';

/**
 * What a run installs: the checkout builds the registry from the working tree and installs the packed workspace
 * packages, and the published run installs from the real address and the packages on npm, as a user does.
 */
export interface Options {
	base: Base;
	source: Source;
	/** The folder the app, the packs and the built registry are written under. */
	dir: string;
}

const ADDRESS = 'schema-engine/schema-engine';

/** Reads the arguments of the check; a flag it does not know, or a base that is not one of the three, throws. */
export function parseArgs(argv: readonly string[], defaultDir: string): Options {
	const values = new Map<string, string>();
	const args = argv.filter((arg) => arg !== '--');
	for (let index = 0; index < args.length; index += 2) {
		const flag = args[index];
		const value = args[index + 1];
		if (flag === undefined || !['--base', '--source', '--dir'].includes(flag) || value === undefined) {
			throw new Error(
				`Unknown or incomplete argument "${flag}". Use --base <base|radix|aria> [--source checkout|published] [--dir <folder>].`,
			);
		}
		values.set(flag, value);
	}
	const base = BASES.find((candidate) => candidate.id === values.get('--base'));
	if (!base) {
		throw new Error(`--base must be one of ${BASES.map((candidate) => candidate.id).join(', ')}.`);
	}
	const source = values.get('--source') ?? 'checkout';
	if (source !== 'checkout' && source !== 'published') {
		throw new Error('--source must be checkout or published.');
	}
	return { base, source, dir: values.get('--dir') ?? defaultDir };
}

/** The folder of the app of a run, named by base and source so two runs under one folder do not meet. */
export function appDir(options: Options): string {
	return join(options.dir, `app-${options.base.id}-${options.source}`);
}

/**
 * The `shadcn add` arguments for the items of a run.
 *
 * @remarks
 * The checkout run adds the files `shadcn build` wrote, since the CLI reads the real address from GitHub and not from
 * the working tree.
 */
export function addTargets(options: Options): string[] {
	return itemsOf(options.base).map((item) =>
		options.source === 'published' ? `${ADDRESS}/${item}` : join(options.dir, 'registry', `${item}.json`),
	);
}

/**
 * Rewrites the dependencies of a built item to what this run built: the registry items to the built files, and the
 * `@schema-engine/*` packages to the packed ones, so that the install of the checkout never reads GitHub's or npm's copy.
 *
 * @remarks
 * The release ref of an address (`#@schema-engine/registry@<version>`) is dropped: the built file is the working tree,
 * whatever release the ref names. The range of a package is replaced for the same reason: the version it asks for is
 * not on npm until the release this check guards, and pnpm 10 looks a range up before it applies an override. So the
 * install does not prove the ranges; `registry:check` does, since it compares them with the versions of the packages.
 */
export function pointDependenciesAtFiles<T extends { registryDependencies?: string[]; dependencies?: string[] }>(
	item: T,
	registryDir: string,
	tarballs: Readonly<Record<string, string>>,
): T {
	return {
		...item,
		registryDependencies: item.registryDependencies?.map((dependency) =>
			dependency.startsWith(`${ADDRESS}/`)
				? join(registryDir, `${dependency.slice(ADDRESS.length + 1).split('#')[0]}.json`)
				: dependency,
		),
		dependencies: item.dependencies?.map((dependency) => {
			const name = dependency.replace(/(?<=.)@.*$/u, '');
			return Object.hasOwn(tarballs, name) ? `${name}@file:${tarballs[name]}` : dependency;
		}),
	};
}

/** The version a package has in the `catalog:` block of `pnpm-workspace.yaml`, or undefined when it is not there. */
export function catalogVersion(workspaceYaml: string, name: string): string | undefined {
	const block = /^catalog:\s*\r?\n((?:[ \t]+.*\r?\n?)*)/mu.exec(workspaceYaml)?.[1] ?? '';
	for (const line of block.split(/\r?\n/u)) {
		const match = /^\s+['"]?([^'":]+)['"]?:\s*['"]?([^'"\s#]+)/u.exec(line);
		if (match?.[1] === name) return match[2];
	}
	return undefined;
}

/**
 * The `overrides` block the app's `pnpm-workspace.yaml` gets, so that every `@schema-engine/*` package, direct or reached
 * through another, is the packed one.
 *
 * @remarks
 * The packed packages depend on each other as `^<version>`, so without the overrides pnpm installs the published copy
 * beside the packed one and the types of the two split.
 */
export function overridesYaml(tarballs: Readonly<Record<string, string>>): string {
	const lines = Object.entries(tarballs).map(([name, file]) => `  '${name}': file:${file}`);
	return `\noverrides:\n${lines.join('\n')}\n`;
}

/** A type error of a file shadcn installs, which the check does not count against the registry. */
export interface KnownTypeError {
	base: Base['id'];
	/** The path as `tsc` prints it, from the root of the app. */
	file: string;
	code: string;
	/** The first line of the message `tsc` prints. */
	message: string;
	/** Whose defect it is and why it is allowed. */
	reason: string;
}

/**
 * The type errors of shadcn's own files that do not fail a run.
 *
 * @remarks
 * An entry allows one error, so a second one like it fails the run. An error of a file the registry installs is never allowed, whatever this list holds. An entry whose error no longer
 * occurs fails the run, so it is removed once shadcn has fixed it.
 */
export const KNOWN_TYPE_ERRORS: readonly KnownTypeError[] = [
	{
		base: 'aria',
		file: 'src/components/ui/label.tsx',
		code: 'TS6133',
		message: "'React' is declared but its value is never read.",
		reason: "shadcn's React Aria `label` item imports `React` without using it, which the `noUnusedLocals` of the Vite template rejects.",
	},
];

/** The folders of an app that hold what the registry installs. */
const REGISTRY_FOLDERS = ['src/components/schema-engine/', 'src/components/ui/schema-engine/'];

/** What the type check of an app says, with the known errors of shadcn set apart. */
export interface TypeReport {
	/** The errors that fail the run. */
	typeErrors: number;
	knownTypeErrors: number;
	/** The entries of the allow list for this base whose error did not occur. */
	staleTypeErrors: readonly KnownTypeError[];
}

/**
 * Sorts the errors of a `tsc` run of an app into the known ones of shadcn and the rest.
 *
 * @remarks
 * A run that exits with a failure and prints no error line counts as one error.
 */
export function readTypeErrors(
	status: number,
	output: string,
	base: Base['id'],
	known: readonly KnownTypeError[] = KNOWN_TYPE_ERRORS,
): TypeReport {
	const allowed = known.filter((entry) => entry.base === base);
	const occurred = new Set<KnownTypeError>();
	let typeErrors = 0;
	let knownTypeErrors = 0;
	for (const line of output.split(/\r?\n/u)) {
		if (!/(?:^|: )error TS\d+:/u.test(line)) continue;
		const [, file, code, message] = /^(.+?)\(\d+,\d+\): error (TS\d+): (.*)$/u.exec(line) ?? [];
		const entry = allowed.find(
			(candidate) =>
				candidate.file === file &&
				candidate.code === code &&
				candidate.message === message &&
				!occurred.has(candidate) &&
				!REGISTRY_FOLDERS.some((folder) => candidate.file.startsWith(folder)),
		);
		if (entry) {
			occurred.add(entry);
			knownTypeErrors += 1;
		} else {
			typeErrors += 1;
		}
	}
	if (status !== 0 && typeErrors === 0 && knownTypeErrors === 0) typeErrors = 1;
	return { typeErrors, knownTypeErrors, staleTypeErrors: allowed.filter((entry) => !occurred.has(entry)) };
}

/** The outcome of one run, as the summary and the exit code read it. */
export interface Result extends TypeReport {
	base: Base;
	source: Source;
	smokeFailed: number | 'did not run' | 'unhandled errors';
	smokePassed: number;
}

/** True when the installed app has no type error but the known ones, all of which occurred, and every smoke case passed. */
export function passed(result: Result): boolean {
	return result.typeErrors === 0 && result.staleTypeErrors.length === 0 && result.smokeFailed === 0;
}

/** The one-line summary of a run. */
export function summarize(result: Result): string {
	const smoke =
		result.smokeFailed === 'did not run'
			? 'smoke did not run (the test file failed to load)'
			: result.smokeFailed === 'unhandled errors'
				? `smoke ${result.smokePassed} passed, but Vitest reported errors outside the cases`
				: `smoke ${result.smokePassed} passed, ${result.smokeFailed} failed`;
	const known = result.knownTypeErrors > 0 ? ` (plus ${result.knownTypeErrors} known of shadcn)` : '';
	const stale = result.staleTypeErrors
		.map((entry) => `; ${entry.file} no longer has ${entry.code}, remove its KNOWN_TYPE_ERRORS entry`)
		.join('');
	return `${passed(result) ? '[pass]' : '[fail]'} ${result.base.id} (${result.source}): ${result.typeErrors} type errors${known}, ${smoke}${stale}`;
}

/** The counts of a Vitest run, read from its summary lines. */
export function readVitestCounts(output: string): { passed: number; failed: number } | undefined {
	const line = /^\s*Tests\s+(.*)$/mu.exec(output)?.[1];
	if (line === undefined || line.startsWith('no tests')) return undefined;
	const count = (word: string) => Number(new RegExp(`(\\d+) ${word}`, 'u').exec(line)?.[1] ?? 0);
	return { passed: count('passed'), failed: count('failed') };
}

/** The items of the aggregate that are not inputs: they hold no value, so the smoke test has nothing to fill. */
const NOT_INPUT_STEMS = ['submission-alert', 'submit-button', 'fieldset', 'array-elements'];

/**
 * The `$type` of every input the Base UI aggregate of a catalog installs, by the names of its items.
 *
 * @remarks
 * An element item is named `schema-engine-form-<$type>`; the primitives, the recipes and the utilities share the prefix
 * and are not elements. The test of this module compares the result with the cases of the smoke test, so an input
 * added to the catalog without a case fails here, before an installed app does.
 */
export function inputTypes(catalog: { items: { name: string; registryDependencies?: string[] }[] }): string[] {
	const aggregate = catalog.items.find((item) => item.name === 'schema-form');
	const stems = (aggregate?.registryDependencies ?? [])
		.map((dependency) => /\/schema-engine-form-([a-z-]+)(?:#.*)?$/u.exec(dependency)?.[1])
		.filter((stem): stem is string => stem !== undefined && !stem.endsWith('-primitive') && stem !== 'utils');
	return stems.filter((stem) => !NOT_INPUT_STEMS.includes(stem));
}

/** The distinct `$type` literals a source text spells, in order of first appearance. */
export function typesInSource(source: string): string[] {
	return [...new Set([...source.matchAll(/\$type: '([a-z-]+)'/gu)].map((match) => match[1]!))];
}

/**
 * What a Vitest run says about the smoke test, from its exit status and its output.
 *
 * @remarks
 * The counts alone are not enough: a control that throws in an event handler or leaves a rejected promise makes Vitest
 * report unhandled errors and exit 1 while every case passes, so a non-zero status with no failed case is a failure of
 * its own.
 */
export function smokeOutcome(status: number, output: string): Pick<Result, 'smokeFailed' | 'smokePassed'> {
	const counts = readVitestCounts(output);
	if (!counts) return { smokeFailed: 'did not run', smokePassed: 0 };
	if (status !== 0 && counts.failed === 0) return { smokeFailed: 'unhandled errors', smokePassed: counts.passed };
	return { smokeFailed: counts.failed, smokePassed: counts.passed };
}

/**
 * Why a folder cannot hold a run, or undefined when it can.
 *
 * @remarks
 * A run deletes what it wrote under the folder, including `<folder>/registry`, so the folder must not be the checkout,
 * inside it, or one of its parents. Both paths are expected resolved (`realpathSync`), so a link cannot hide it.
 */
export function dirProblem(dir: string, repoRoot: string): string | undefined {
	if (isInside(dir, repoRoot)) {
		return `--dir ${dir} is the repository or inside it; a run deletes under it. Use a folder outside the checkout.`;
	}
	if (isInside(repoRoot, dir)) {
		return `--dir ${dir} holds the repository; a run deletes under it. Use a folder outside the checkout.`;
	}
	return undefined;
}

/** True when `child` is `parent` or below it. */
function isInside(child: string, parent: string): boolean {
	const path = relative(parent, child);
	return path === '' || (path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path));
}

/** The path of the tarball `pnpm pack --json` wrote, read from its standard output alone. */
export function packedFile(stdout: string): string {
	const start = stdout.indexOf('{');
	const filename = start === -1 ? undefined : (JSON.parse(stdout.slice(start)) as { filename?: unknown }).filename;
	if (typeof filename !== 'string') throw new Error(`pnpm pack --json printed no filename: ${stdout}`);
	return filename;
}
