import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { build, type Plugin } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const packagesDirectory = path.join(root, 'packages');

/** One thing an app writes against a built package, and the bundle it makes. */
export interface BundleFixture {
	/** What the fixture imports, as the report names it. */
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
	/** The bytes the modules of zod's locales contribute to the output. */
	readonly localeBytes: number;
}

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

/** The page whose imports the quick-start fixture bundles. */
const QUICK_START = path.join(root, 'apps/docs/src/content/docs/schema-engine/quick-start.mdx');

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
export function entryFixtures(): BundleFixture[] {
	return readdirSync(packagesDirectory)
		.toSorted()
		.flatMap((directory) => builtEntries(path.join(packagesDirectory, directory)))
		.flatMap(({ name, specifier, file }) => {
			const resolveDir = path.dirname(file);
			const quoted = JSON.stringify(file);
			const names = specifier === name ? NAMED_IMPORTS[name] : undefined;
			const named = names
				? [
						{
							label: `${specifier} { ${names.join(', ')} }`,
							contents: `import { ${names.join(', ')} } from ${quoted}; console.log(${names.join(', ')});`,
							resolveDir,
						},
					]
				: [];
			return [...named, { label: `${specifier} (all)`, contents: `export * from ${quoted};`, resolveDir }];
		});
}

/**
 * Serves the titled snippets of the quick start as the files an app would have, so `main.ts` bundles with the
 * `./actions` and `./components` it imports.
 */
function quickStartFiles(page: string): Plugin {
	const files = new Map(
		[...page.matchAll(/```ts title="([^"]+)"\n([\s\S]*?)```/g)].map((match) => [match[1] ?? '', match[2] ?? '']),
	);
	return {
		name: 'quick-start-files',
		setup(api) {
			api.onResolve({ filter: /^\.\// }, (args) => {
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
 * Read from the page, so the check follows what the page teaches and an import it adds is bundled.
 */
export function quickStartFixture(): BundleFixture {
	return {
		label: 'quick start (main.ts)',
		contents: "export * from './main.ts';",
		resolveDir: path.join(root, 'apps/docs'),
		plugins: [quickStartFiles(readFileSync(QUICK_START, 'utf8'))],
	};
}

/** Bundles a fixture for the browser, minified, with every workspace peer and zod included, as an app's bundler does. */
export async function bundle(fixture: BundleFixture): Promise<BundleReport> {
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
	if (script === undefined) throw new Error(`The bundle of ${fixture.label} has no script.`);
	const localeBytes = Object.values(result.metafile.outputs)
		.flatMap((output) => Object.entries(output.inputs))
		.filter(([input]) => input.includes('zod/v4/locales/'))
		.reduce((total, [, { bytesInOutput }]) => total + bytesInOutput, 0);
	return {
		label: fixture.label,
		minified: script.contents.length,
		gzip: gzipSync(script.contents).length,
		brotli: brotliCompressSync(script.contents).length,
		localeBytes,
	};
}
