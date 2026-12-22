import { spawnSync } from 'node:child_process';
import {
	appendFileSync,
	copyFileSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import {
	PLAYWRIGHT_VERSION,
	SHADCN_PRESET,
	SHADCN_VERSION,
	PACKED_PACKAGES,
	SMOKE_PACKAGES,
	addTargets,
	appDir,
	catalogVersion,
	dirProblem,
	overridesYaml,
	packedFile,
	parseArgs,
	passed,
	pointDependenciesAtFiles,
	readTypeErrors,
	smokeOutcome,
	summarize,
	type Options,
	type Result,
} from './registry-install.ts';

const root = join(import.meta.dirname, '..');

/** The Vitest configuration of the smoke test, merged over the app's own Vite configuration. */
const VITEST_CONFIG = `import { mergeConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import viteConfig from './vite.config.ts';

export default mergeConfig(viteConfig, {
	test: {
		include: ['src/smoke/**/*.browser.test.tsx'],
		setupFiles: ['./src/smoke/setup.ts'],
		browser: {
			enabled: true,
			headless: true,
			provider: playwright(),
			instances: [{ browser: 'chromium' }],
			viewport: { width: 1280, height: 720 },
		},
	},
});
`;

/** Loads the app's stylesheet, so the components render with the styles an app has, and unmounts and unmocks after each case. */
const SMOKE_SETUP = `import '../index.css';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});
`;

interface Run {
	status: number;
	output: string;
	/** The standard output alone, for a command whose output is read as data. */
	stdout: string;
}

/**
 * Runs a command, echoes what it prints, and returns its exit status with the output.
 *
 * @remarks
 * A command that cannot start reports status 1, so a missing binary fails the run like a failing check.
 */
function run(command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv = {}): Run {
	const result = spawnSync(command, args, {
		cwd,
		encoding: 'utf8',
		env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', ...env },
		maxBuffer: 256 * 1024 * 1024,
	});
	const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
	process.stdout.write(output);
	return { status: result.status ?? 1, output, stdout: result.stdout ?? '' };
}

/** Runs a command that has to succeed; the run stops with its failure. */
function must(command: string, args: readonly string[], cwd: string, env?: NodeJS.ProcessEnv): Run {
	const result = run(command, args, cwd, env);
	if (result.status !== 0) {
		throw new Error(`${command} ${args.join(' ')} exited with ${result.status} in ${cwd}`);
	}
	return result;
}

const shadcn = (args: readonly string[], cwd: string): Run =>
	must('pnpm', ['dlx', `shadcn@${SHADCN_VERSION}`, ...args], cwd);

function readJson(file: string): Record<string, unknown> {
	return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
}

/** Builds the registry of the working tree and packs the workspace packages it consumes; returns the tarballs by name. */
function buildCheckout(options: Options): Record<string, string> {
	must('pnpm', ['turbo', 'build:lib', ...PACKED_PACKAGES.map((name) => `--filter=@schema-engine/${name}`)], root);
	const packs = join(options.dir, 'packs');
	mkdirSync(packs, { recursive: true });
	const tarballs: Record<string, string> = {};
	for (const name of PACKED_PACKAGES) {
		const packed = must('pnpm', ['pack', '--json', '--pack-destination', packs], join(root, 'packages', name));
		tarballs[`@schema-engine/${name}`] = packedFile(packed.stdout);
	}

	const registryDir = join(options.dir, 'registry');
	rmSync(registryDir, { recursive: true, force: true });
	shadcn(['build', '-o', registryDir], root);
	for (const file of readdirSync(registryDir).filter((entry) => entry !== 'registry.json')) {
		const path = join(registryDir, file);
		writeFileSync(path, JSON.stringify(pointDependenciesAtFiles(readJson(path), registryDir, tarballs)));
	}
	return tarballs;
}

/**
 * Makes every `@schema-engine/*` package of the app the packed one.
 *
 * @remarks
 * The overrides cover the packages one packed package depends on, and the direct dependencies cover the peers (pnpm 10
 * does not override a peer, and resolves it from the app's own dependencies), so neither alone leaves one copy. The app
 * then has every package whatever an item lists, so an item that forgets one passes here and fails `registry:check`,
 * which compares the imports of its files with its dependencies.
 */
function usePackedPackages(app: string, tarballs: Record<string, string>): void {
	appendFileSync(join(app, 'pnpm-workspace.yaml'), overridesYaml(tarballs));
	must('pnpm', ['add', ...Object.values(tarballs)], app);
}

/** Adds Vitest browser mode and the smoke test to the app, and runs it; returns what the run says of it. */
function runSmoke(app: string): Pick<Result, 'smokeFailed' | 'smokePassed'> {
	const workspace = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
	const rootManifest = readJson(join(root, 'package.json')).devDependencies as Record<string, string>;
	const versions = SMOKE_PACKAGES.map((name) => {
		const version = catalogVersion(workspace, name) ?? rootManifest[name];
		if (!version) throw new Error(`No version of ${name} in the catalog or the root manifest.`);
		return `${name}@${version}`;
	});
	must('pnpm', ['add', '-D', ...versions, `playwright@${PLAYWRIGHT_VERSION}`], app);
	must('pnpm', ['exec', 'playwright', 'install', ...(process.env.CI ? ['--with-deps'] : []), 'chromium'], app);

	mkdirSync(join(app, 'src', 'smoke'), { recursive: true });
	writeFileSync(join(app, 'vitest.config.ts'), VITEST_CONFIG);
	writeFileSync(join(app, 'src', 'smoke', 'setup.ts'), SMOKE_SETUP);
	copyFileSync(
		join(import.meta.dirname, 'registry-install', 'app-smoke.tsx'),
		join(app, 'src', 'smoke', 'registry.browser.test.tsx'),
	);
	const result = run('pnpm', ['exec', 'vitest', 'run'], app);
	return smokeOutcome(result.status, result.output);
}

/**
 * Installs the registry into a fresh shadcn app of one base, type-checks the app, and fills and submits every input in
 * a browser.
 *
 * @remarks
 * Nothing here is a stand-in: the app's `ui` components are the ones shadcn installs, and the registry is added by the
 * shadcn CLI. The type check runs before the smoke test is copied in, so it counts only the files the registry
 * installed and shadcn's own, and the smoke test runs even when it fails, so one run reports both. The exit status is 1
 * when either fails; `KNOWN_TYPE_ERRORS` names the errors of shadcn that do not.
 */
function main(): number {
	const print = process.argv.indexOf('--print-version');
	if (print !== -1) {
		const versions: Record<string, string> = { shadcn: SHADCN_VERSION, playwright: PLAYWRIGHT_VERSION };
		const version = versions[process.argv[print + 1] ?? ''];
		if (!version) throw new Error(`--print-version takes ${Object.keys(versions).join(' or ')}.`);
		process.stdout.write(`${version}\n`);
		return 0;
	}
	const options = parseArgs(process.argv.slice(2), join(tmpdir(), 'schema-engine-registry-install'));
	mkdirSync(options.dir, { recursive: true });
	const refused = dirProblem(realpathSync(options.dir), realpathSync(root));
	if (refused) throw new Error(refused);
	const app = appDir(options);
	rmSync(app, { recursive: true, force: true });

	const tarballs = options.source === 'checkout' ? buildCheckout(options) : undefined;
	shadcn(['init', '-t', 'vite', '-b', options.base.id, '-y', '-n', basename(app), '-p', SHADCN_PRESET], options.dir);
	if (tarballs) usePackedPackages(app, tarballs);
	shadcn(['add', '-y', ...addTargets(options)], app);

	const types = run('pnpm', ['exec', 'tsc', '--noEmit', '-p', 'tsconfig.app.json'], app);
	const smoke = runSmoke(app);
	const result: Result = {
		base: options.base,
		source: options.source,
		...readTypeErrors(types.status, types.output, options.base.id),
		...smoke,
	};

	const line = summarize(result);
	process.stdout.write(`\n${line}\n`);
	if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
	return passed(result) ? 0 : 1;
}

process.exit(main());
