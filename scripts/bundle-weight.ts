import path from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { build, type Metafile, type Plugin } from 'esbuild';
import { attributeBytes } from './source-attribution.ts';

/** Where a splitting build writes, which it never does: `write` is off and the files are read from memory. */
const OUTPUT_DIRECTORY = path.join(process.cwd(), '.bundle-weight');

/** One thing an app writes against a package, and the bundle it makes. */
export interface BundleFixture {
	/** What the fixture imports, as a report names it. */
	readonly label: string;
	/** The module source esbuild bundles. */
	readonly contents: string;
	/** The directory the fixture's bare imports resolve from. */
	readonly resolveDir: string;
	readonly plugins?: Plugin[];
	/** Modules left out of the bundle, as an app leaves its framework to the page. */
	readonly external?: readonly string[];
	/**
	 * Splits the bundle at its dynamic `import()` calls, as an app's bundler does, so the report separates the first
	 * load from the whole.
	 */
	readonly splitting?: boolean;
	/**
	 * A `tsconfig.json` to use in place of the one that sits above `resolveDir`.
	 *
	 * @remarks A package's own `tsconfig.json` maps its name to its source, so a fixture that imports the package by name
	 * would bundle the source and not the `dist` an app installs.
	 */
	readonly tsconfigRaw?: string;
	/** Identifiers the bundler replaces with a value, as an app's production build replaces `process.env.NODE_ENV`. */
	readonly define?: Readonly<Record<string, string>>;
}

export interface BundleReport {
	readonly label: string;
	/**
	 * The bytes a page loads before any dynamic `import()` runs: the whole bundle unless the fixture splits.
	 *
	 * @remarks Every compressed size is the sum of each chunk compressed on its own, as a server sends them, so the figures of a split and an unsplit bundle compare.
	 */
	readonly minified: number;
	readonly gzip: number;
	/** Computed when first read: Brotli at its default quality takes seconds on a bundle of this size, and a test that asserts on `minified` has no use for it. */
	readonly brotli: number;
	/** The bytes of every chunk, the ones a dynamic `import()` loads included: `minified` unless the fixture splits. */
	readonly totalMinified: number;
	readonly totalGzip: number;
	/** Computed when first read, as {@link BundleReport.brotli} is. */
	readonly totalBrotli: number;
	/** The bytes each module contributes to the output, by the path the bundler read it at; a module it shook out is absent. */
	readonly modules: Readonly<Record<string, number>>;
	/** The bytes the modules of zod, locales included, contribute to the output. */
	readonly zodBytes: number;
	/** The bytes the modules of zod's locales contribute to the output. */
	readonly localeBytes: number;
	/**
	 * The modules the bundle reached, as absolute paths, those it read with the `empty` loader (a
	 * stylesheet) and those it shook out included; a module that only a removed branch imports is absent.
	 */
	readonly reached: readonly string[];
	/**
	 * The entry module of each chunk that loads only after a dynamic `import()` runs, in a splitting bundle; empty
	 * when the bundle does not split.
	 */
	readonly lazyEntries: readonly string[];
	/** Whether the output holds the code that parses, checks and runs derivations, which only `defineDerivation` brings along. */
	readonly derivationCode: boolean;
	/**
	 * The modules of that code that contribute bytes to the output, by their path from `packages/forms`.
	 *
	 * @remarks Read from the source maps, so a module counts whether the bundle read it from `src` or from a built `dist`, and whatever text it holds.
	 */
	readonly derivationModules: readonly string[];
}

/**
 * The modules that only the code a `defineDerivation` result carries holds: the authoring catalog and instructions, the
 * store, the evaluator, the binding of an element's props and defaults, the parser, the checks, the export schema and the `fetch` of a derivation with its origin policy.
 * A bundle that has bytes from any of them has derivation code.
 */
const DERIVATION_MODULES =
	/[\\/]packages[\\/]forms[\\/](src[\\/](?:derivations[\\/](?:bound-defaults|bound-props|bound-readers|define-derivation|derivation-cache|derived-store|engine-support|evaluate|export-support|origin-fetch)|lib[\\/](?:validate-form[\\/](?:derivation-checks|derivation-graph|derivation-schema|parse-derivations)|exported-derivation-envelope))\.ts)$/;

/**
 * Text that only the code a `defineDerivation` result carries holds, one string for each module of it, for a bundle that
 * has no source map to read. A bundle that has any of them has that module, whatever the modules are named once bundled.
 */
export const DERIVATION_CODE_MARKERS = [
	'A form lists derivations in',
	'names a $type no derivation is registered for',
	'Derivation id must be a non-empty string',
	'forms/derivation-cycle',
	'Unique identifier for this derivation',
	'A derivation request failed before it got a response.',
	'drops the default derivation',
];

/**
 * Bundles a fixture for the browser, minified, with every workspace peer and zod included, as an app's bundler does,
 * and reads what the bundle holds.
 *
 * @remarks
 * Sums `bytesInOutput` over the output's inputs. The metafile's top-level `inputs` lists a module that was reached
 * and then shaken out, so it cannot tell a locale that ships from one that does not.
 */
export async function measureBundle(fixture: BundleFixture): Promise<BundleReport> {
	const result = await build({
		stdin: { contents: fixture.contents, resolveDir: fixture.resolveDir, sourcefile: 'fixture.ts' },
		bundle: true,
		write: false,
		metafile: true,
		minify: true,
		format: 'esm',
		platform: 'browser',
		logLevel: 'silent',
		loader: { '.css': 'empty' },
		plugins: fixture.plugins,
		external: fixture.external ? [...fixture.external] : undefined,
		splitting: fixture.splitting,
		tsconfigRaw: fixture.tsconfigRaw,
		define: fixture.define ? { ...fixture.define } : undefined,
		sourcemap: 'external',
		outdir: OUTPUT_DIRECTORY,
	});
	const scripts = result.outputFiles.filter((file) => file.path.endsWith('.js'));
	const outputs = Object.entries(result.metafile.outputs).filter(([name]) => name.endsWith('.js'));
	const inputs = outputs.flatMap(([, output]) => Object.entries(output.inputs));
	const bytesOf = (pattern: string): number =>
		inputs
			.filter(([input]) => input.includes(pattern))
			.reduce((total, [, { bytesInOutput }]) => total + bytesInOutput, 0);
	const loaded = firstLoad(result.metafile.outputs);
	const first = fixture.splitting
		? scripts.filter((file) => loaded.has(path.relative(process.cwd(), file.path)))
		: scripts;
	const sizeOf = (files: readonly { contents: Uint8Array }[], compress?: (bytes: Uint8Array) => Uint8Array): number =>
		files.reduce((total, file) => total + (compress ? compress(file.contents) : file.contents).length, 0);
	const derivationModules = [
		...new Set(
			scripts.flatMap((file) => {
				const map = result.outputFiles.find((output) => output.path === `${file.path}.map`);
				if (!map) return [];
				const bytes = attributeBytes(file.text, JSON.parse(map.text), path.dirname(file.path));
				return Object.entries(bytes).flatMap(([source, size]) => {
					const found = size > 0 ? DERIVATION_MODULES.exec(source) : null;
					return found?.[1] ? [found[1]] : [];
				});
			}),
		),
	].toSorted();
	let brotli: number | undefined;
	let totalBrotli: number | undefined;
	return {
		label: fixture.label,
		minified: sizeOf(first),
		gzip: sizeOf(first, gzipSync),
		get brotli() {
			brotli ??= sizeOf(first, brotliCompressSync);
			return brotli;
		},
		totalMinified: sizeOf(scripts),
		totalGzip: sizeOf(scripts, gzipSync),
		get totalBrotli() {
			totalBrotli ??= sizeOf(scripts, brotliCompressSync);
			return totalBrotli;
		},
		modules: Object.fromEntries(
			inputs
				.filter(([, { bytesInOutput }]) => bytesInOutput > 0)
				.map(([input, { bytesInOutput }]) => [input, bytesInOutput]),
		),
		zodBytes: bytesOf('/zod/v4/'),
		localeBytes: bytesOf('/zod/v4/locales/'),
		reached: Object.keys(result.metafile.inputs).map((input) => path.resolve(process.cwd(), input)),
		lazyEntries: fixture.splitting
			? outputs.flatMap(([name, output]) =>
					loaded.has(name) || output.entryPoint === undefined
						? []
						: [path.resolve(process.cwd(), output.entryPoint)],
				)
			: [],
		derivationCode:
			derivationModules.length > 0 ||
			scripts.some((file) => {
				const text = new TextDecoder().decode(file.contents);
				return DERIVATION_CODE_MARKERS.some((marker) => text.includes(marker));
			}),
		derivationModules,
	};
}

/**
 * The chunks a page loads before any dynamic `import()` runs: the entry and everything it imports with a static
 * `import`, followed through the chunks.
 */
function firstLoad(outputs: Metafile['outputs']): Set<string> {
	const entry = Object.entries(outputs).find(([, output]) => output.entryPoint?.endsWith('fixture.ts'))?.[0];
	const loaded = new Set<string>();
	const pending = entry === undefined ? [] : [entry];
	for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
		if (loaded.has(name)) continue;
		loaded.add(name);
		for (const edge of outputs[name]?.imports ?? []) {
			if (edge.kind === 'import-statement' && !edge.external) pending.push(edge.path);
		}
	}
	return loaded;
}

/**
 * A fixture that must hold zod's locales, because it reads `z.core` as a value.
 *
 * @remarks
 * A check that expects zero locale bytes passes when it measures nothing: a moved locale folder or a changed
 * match finds none in any bundle. The control proves the measurement can see a locale, so it fails first.
 */
export function localeControl(resolveDir: string): BundleFixture {
	return {
		label: 'control (z.core read as a value)',
		contents: "import * as z from 'zod/mini'; console.log(z.core);",
		resolveDir,
	};
}

/**
 * What makes a report prove nothing: an empty bundle, or one that expects zod and holds none (zod left external,
 * or an entry that no longer reaches it).
 */
export function vacuousBundle(report: BundleReport, reachesZod: boolean): string | undefined {
	if (report.minified === 0) return `${report.label}: the bundle is empty`;
	if (reachesZod && report.zodBytes === 0)
		return `${report.label}: the bundle holds no zod, so a locale could not show`;
	return undefined;
}
