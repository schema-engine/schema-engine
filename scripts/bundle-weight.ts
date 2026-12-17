import { brotliCompressSync, gzipSync } from 'node:zlib';
import { build, type Plugin } from 'esbuild';

/** One thing an app writes against a package, and the bundle it makes. */
export interface BundleFixture {
	/** What the fixture imports, as a report names it. */
	readonly label: string;
	/** The module source esbuild bundles. */
	readonly contents: string;
	/** The directory the fixture's bare imports resolve from. */
	readonly resolveDir: string;
	readonly plugins?: Plugin[];
}

export interface BundleReport {
	readonly label: string;
	readonly minified: number;
	readonly gzip: number;
	readonly brotli: number;
	/** The bytes the modules of zod, locales included, contribute to the output. */
	readonly zodBytes: number;
	/** The bytes the modules of zod's locales contribute to the output. */
	readonly localeBytes: number;
}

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
	});
	const script = result.outputFiles.find((file) => !file.path.endsWith('.css'));
	const inputs = Object.values(result.metafile.outputs).flatMap((output) => Object.entries(output.inputs));
	const bytesOf = (pattern: string): number =>
		inputs
			.filter(([input]) => input.includes(pattern))
			.reduce((total, [, { bytesInOutput }]) => total + bytesInOutput, 0);
	const contents = script?.contents ?? new Uint8Array();
	return {
		label: fixture.label,
		minified: contents.length,
		gzip: gzipSync(contents).length,
		brotli: brotliCompressSync(contents).length,
		zodBytes: bytesOf('/zod/v4/'),
		localeBytes: bytesOf('/zod/v4/locales/'),
	};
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
