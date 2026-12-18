import { copyFileSync, existsSync, globSync, realpathSync, watch as watchFs, type FSWatcher } from 'node:fs';
import path from 'node:path';
import { build, context, type BuildContext, type BuildOptions, type Plugin } from 'esbuild';

interface BuildLibOptions {
	cwd?: string;
	entryGlobs: string[];
	exclude?: string[];
	outdir?: string;
	outbase?: string;
	/**
	 * Moves what the output files share into chunks.
	 *
	 * @remarks
	 * With `preserveModules` nothing but the compiler's own helpers is left to share, so this puts them in one
	 * chunk that the modules import, where the default gives every module that needs them its own copy. A package
	 * whose modules are decorated (each lowered decorator brings about 1.5 KB of helpers) turns it on, since an app
	 * that loads a dozen of its modules would otherwise carry a dozen copies. The chunk has no load-time effect, so it
	 * stays out of `sideEffects` and a bundler drops it when nothing imports it.
	 */
	splitting?: boolean;
	/**
	 * Writes one output file per source module and keeps every import between them as a relative `.js` import.
	 *
	 * @remarks
	 * Every eligible module under `outbase` becomes an entry point, whether or not an entry glob reaches it, because an
	 * import that stays external is no longer followed to its target. A package that lists its load-time side effects
	 * in `sideEffects` needs this: hashed shared chunks cannot be listed, and a bundler that drops an unlisted chunk
	 * drops the elements it registers. It turns `splitting` off by default, since nothing is left to share, so each file
	 * carries the few compiler helpers it uses.
	 */
	preserveModules?: boolean;
	/** Rebuilds when a source file changes, instead of building once; defaults to whether `--watch` is on the command line. */
	watch?: boolean;
	minify?: boolean;
	external?: string[];
	plugins?: Plugin[];
	onEnd?: () => void | Promise<void>;
}

/**
 * Keeps each import that resolves to a script inside `outbase` as an external relative `.js` import of the module's own output file.
 *
 * @remarks
 * Stylesheet imports are left to the plugins that stub them or the CSS bundler. A target outside `outbase` is bundled.
 * esbuild resolves a target to its real path, so `outbase` is compared by its real path too.
 */
function preserveModulesPlugin(outbaseLink: string): Plugin {
	const outbase = realpathSync(outbaseLink);
	return {
		name: 'preserve-modules',
		setup(buildApi) {
			buildApi.onResolve({ filter: /.*/ }, async (args) => {
				const isScriptImport = args.kind === 'import-statement' || args.kind === 'dynamic-import';
				if (!isScriptImport || args.pluginData?.preserveModules || args.path.endsWith('.css')) {
					return null;
				}
				const resolved = await buildApi.resolve(args.path, {
					importer: args.importer,
					kind: args.kind,
					namespace: args.namespace,
					resolveDir: args.resolveDir,
					pluginData: { preserveModules: true },
				});
				const target = resolved.path;
				const isInsideOutbase =
					!resolved.external && path.isAbsolute(target) && !path.relative(outbase, target).startsWith('..');
				if (resolved.errors.length > 0 || !isInsideOutbase || !/\.[cm]?[jt]sx?$/.test(target)) {
					return null;
				}
				const relative = path
					.relative(path.dirname(args.importer), target)
					.replace(/\.[cm]?[jt]sx?$/, '.js')
					.split(path.sep)
					.join('/');
				return { path: relative.startsWith('.') ? relative : `./${relative}`, external: true };
			});
		},
	};
}

function collectEntryPoints(cwd: string, patterns: string[], exclude: string[]): string[] {
	const files = new Set<string>();
	for (const pattern of patterns) {
		for (const file of globSync(pattern, { cwd })) {
			if (exclude.some((fragment) => file.includes(fragment))) {
				continue;
			}
			files.add(path.join(cwd, file));
		}
	}
	return [...files];
}

/**
 * Puts the skill router of `@schema-engine/registry` into the `skill` folder of a package that ships a skill.
 *
 * @remarks
 * The router is one file, `packages/registry/skill/SKILL.md`. Every published package carries a copy, so an agent that installed
 * only that package finds it, whatever the package manager links at the top level. The copy is derived on every build and is
 * not tracked.
 */
function copySkillRouter(cwd: string): void {
	const router = path.resolve(cwd, '../registry/skill/SKILL.md');
	const skillRoot = path.join(cwd, 'skill');
	if (path.resolve(skillRoot, 'SKILL.md') === router || !existsSync(skillRoot) || !existsSync(router)) return;
	copyFileSync(router, path.join(skillRoot, 'SKILL.md'));
}

/** How long the source folder must be quiet before a watch build looks for added or removed modules. */
const WATCH_DEBOUNCE_MS = 50;

/** What a watch build returns: `stop` ends it, and no build is running when it resolves. */
export interface BuildLibWatcher {
	stop(): Promise<void>;
}

/**
 * Builds a library with esbuild, once or, with `watch`, until it is stopped.
 *
 * @remarks
 * With `preserveModules`, esbuild learns its entry points when the build starts, and an import that stays external is not
 * followed. A watch build therefore compares the source modules after each build and whenever the source folder changes
 * (esbuild watches only the files it read, so it never sees a new file) and, when the set changed, starts the build again
 * with the new entry points. A helper that an existing module begins to import, and a module nothing imports yet, are
 * emitted without a restart. Replacing the build is serialized, and `stop` ends the watchers and any replacement under way.
 */
export async function buildLib(options: BuildLibOptions): Promise<BuildLibWatcher | undefined> {
	const cwd = options.cwd ?? process.cwd();
	copySkillRouter(cwd);
	const watch = options.watch ?? process.argv.includes('--watch');
	const outdir = path.resolve(cwd, options.outdir ?? 'dist');
	const outbase = path.resolve(cwd, options.outbase ?? 'src');
	const exclude = options.exclude ?? ['.test.', '.stories.', '.play.'];
	const sourceModules = options.preserveModules
		? [`${path.relative(cwd, outbase)}/**/*.ts`, `${path.relative(cwd, outbase)}/**/*.tsx`]
		: [];
	const findEntryPoints = () => collectEntryPoints(cwd, [...options.entryGlobs, ...sourceModules], exclude);
	const entryPoints = findEntryPoints();

	if (entryPoints.length === 0) {
		throw new Error(`No entry points matched ${options.entryGlobs.join(', ')}`);
	}

	const plugins = [...(options.plugins ?? [])];
	if (options.preserveModules) {
		plugins.push(preserveModulesPlugin(outbase));
	}

	const onEnd = options.onEnd;
	if (onEnd) {
		plugins.push({
			name: 'on-end',
			setup(buildApi) {
				buildApi.onEnd(async (result) => {
					if (result.errors.length === 0) {
						await onEnd();
					}
				});
			},
		});
	}

	const esbuildOptions: BuildOptions = {
		absWorkingDir: cwd,
		entryPoints,
		outdir,
		outbase,
		bundle: true,
		format: 'esm',
		platform: 'browser',
		target: 'es2022',
		splitting: options.splitting ?? !options.preserveModules,
		minify: watch ? false : (options.minify ?? false),
		sourcemap: 'external',
		packages: 'external',
		external: options.external ?? [],
		define: {
			'process.env.NODE_ENV': watch ? '"development"' : '"production"',
		},
		logLevel: 'info',
		plugins,
	};

	if (!watch) {
		await build({ ...esbuildOptions, entryPoints });
		return undefined;
	}

	let watched = entryPoints;
	let stopped = false;
	let running: BuildContext | undefined;
	let queue: Promise<void> = Promise.resolve();
	const refresh = async (): Promise<void> => {
		if (stopped) return;
		const next = findEntryPoints();
		if (next.length === watched.length && next.every((file) => watched.includes(file))) return;
		const replacement = await context({ ...esbuildOptions, entryPoints: next });
		watched = next;
		if (stopped) {
			await replacement.dispose();
			return;
		}
		const previous = running;
		running = replacement;
		await previous?.dispose();
		await replacement.watch();
	};
	const scheduleRefresh = (): void => {
		queue = queue.then(refresh).catch((error: unknown) => {
			console.error(
				'The rebuild after a change of source modules failed; the running build keeps watching.',
				error,
			);
		});
	};
	let sourceWatcher: FSWatcher | undefined;
	let debounce: ReturnType<typeof setTimeout> | undefined;
	if (options.preserveModules) {
		plugins.push({
			name: 'restart-on-new-modules',
			setup(buildApi) {
				buildApi.onEnd(scheduleRefresh);
			},
		});
		sourceWatcher = watchFs(outbase, { recursive: true }, () => {
			clearTimeout(debounce);
			debounce = setTimeout(scheduleRefresh, WATCH_DEBOUNCE_MS);
		});
		sourceWatcher.on('error', (error) => {
			console.error('Watching the source folder failed; the watch build stops.', error);
			void stop();
		});
	}
	const stop = async (): Promise<void> => {
		stopped = true;
		clearTimeout(debounce);
		sourceWatcher?.close();
		await queue;
		await running?.dispose();
		running = undefined;
	};
	try {
		running = await context({ ...esbuildOptions, entryPoints: watched });
		await running.watch();
	} catch (error) {
		await stop();
		throw error;
	}
	console.log('Watching for changes...');
	return { stop };
}
