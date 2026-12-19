import { join } from 'node:path';

/**
 * The version of the shadcn CLI every run of the registry install check uses, for the app it creates and for the
 * registry it builds.
 *
 * @remarks
 * It is pinned so that a run changes only when a pull request does. shadcn changes without this repository, so the
 * scheduled run moves it on purpose: bump it here (the workflow reads it from the script), run
 * `pnpm check:registry-install -- --base <base>` for each base, and record in the pull request what the new CLI
 * broke. The cache keys of the workflow include it.
 */
export const SHADCN_VERSION = '4.24.1';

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
 * Rewrites the registry dependencies of a built item from the real address to the built files, so that the install
 * of the checkout never reads the GitHub copy.
 */
export function pointDependenciesAtFiles<T extends { registryDependencies?: string[] }>(
	item: T,
	registryDir: string,
): T {
	return {
		...item,
		registryDependencies: item.registryDependencies?.map((dependency) =>
			dependency.startsWith(`${ADDRESS}/`)
				? join(registryDir, `${dependency.slice(ADDRESS.length + 1)}.json`)
				: dependency,
		),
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

/** The number of errors a `tsc` output reports. */
export function countTypeErrors(output: string): number {
	return output.split(/\r?\n/u).filter((line) => /: error TS\d+:/u.test(line)).length;
}

/** The outcome of one run, as the summary and the exit code read it. */
export interface Result {
	base: Base;
	source: Source;
	typeErrors: number;
	smokeFailed: number | 'did not run';
	smokePassed: number;
}

/** True when the installed app type-checks and every smoke case passed. */
export function passed(result: Result): boolean {
	return result.typeErrors === 0 && result.smokeFailed === 0;
}

/** The one-line summary of a run. */
export function summarize(result: Result): string {
	const smoke =
		result.smokeFailed === 'did not run'
			? 'smoke did not run (the test file failed to load)'
			: `smoke ${result.smokePassed} passed, ${result.smokeFailed} failed`;
	return `${passed(result) ? '[pass]' : '[fail]'} ${result.base.id} (${result.source}): ${result.typeErrors} type errors, ${smoke}`;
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
		.map((dependency) => /\/schema-engine-form-([a-z-]+)$/u.exec(dependency)?.[1])
		.filter((stem): stem is string => stem !== undefined && !stem.endsWith('-primitive') && stem !== 'utils');
	return stems.filter((stem) => !NOT_INPUT_STEMS.includes(stem));
}

/** The distinct `$type` literals a source text spells, in order of first appearance. */
export function typesInSource(source: string): string[] {
	return [...new Set([...source.matchAll(/\$type: '([a-z-]+)'/gu)].map((match) => match[1]!))];
}
