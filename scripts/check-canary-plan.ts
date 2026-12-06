import { execFileSync } from 'node:child_process';
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
	findPlanProblems,
	isCanaryVersion,
	lookupPublishedVersion,
	type PlannedPackage,
	type PlannedRelease,
} from './canary-plan.ts';

type WorkspacePackage = PlannedPackage & { version?: string };

type Manifest = {
	name?: string;
	version?: string;
	private?: boolean;
	publishConfig?: { tag?: string; directory?: string };
};

function readJson<T>(file: string): T {
	return JSON.parse(readFileSync(file, 'utf8')) as T;
}

/**
 * Reads the `packages` globs of `pnpm-workspace.yaml`, the list pnpm and Changesets take the workspace from.
 *
 * @remarks
 * Only the block list form is read: `packages:` at the start of a line, then one `- <glob>` per line, optionally quoted
 * and followed by a comment. Any other form throws, so the check refuses instead of missing a package.
 */
function readWorkspaceGlobs(root: string): string[] {
	const lines = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8').split(/\r?\n/u);
	const start = lines.findIndex((line) => /^packages:\s*(?:#.*)?$/u.test(line));
	const globs: string[] = [];
	for (const line of start === -1 ? [] : lines.slice(start + 1)) {
		if (/^\s*(?:#.*)?$/u.test(line)) {
			continue;
		}

		const item = /^\s+-\s+(['"]?)([^'"#\s]+)\1\s*(?:#.*)?$/u.exec(line);
		if (!item) {
			break;
		}

		globs.push(item[2]);
	}

	if (globs.length === 0) {
		throw new Error('pnpm-workspace.yaml has no block list under packages: that canary:check can read');
	}

	return globs;
}

/**
 * Reads the version, the `publishConfig` and, for a package that publishes from a directory, the version in that
 * directory, of each workspace package that is not private.
 */
function readPackages(root: string): Record<string, WorkspacePackage> {
	const globs = readWorkspaceGlobs(root);
	const manifestFiles = globSync(
		globs.filter((glob) => !glob.startsWith('!')).map((glob) => `${glob}/package.json`),
		{
			cwd: root,
			exclude: [
				'**/node_modules/**',
				...globs.filter((glob) => glob.startsWith('!')).map((glob) => `${glob.slice(1)}/package.json`),
			],
		},
	);
	const packages: Record<string, WorkspacePackage> = {};
	for (const manifestFile of manifestFiles) {
		const manifest = readJson<Manifest>(join(root, manifestFile));
		if (!manifest.name || manifest.private) {
			continue;
		}

		const directory = manifest.publishConfig?.directory;
		const publishedManifest = directory ? join(root, dirname(manifestFile), directory, 'package.json') : undefined;
		packages[manifest.name] = {
			version: manifest.version,
			publishConfig: manifest.publishConfig,
			publishedDirectoryVersion:
				publishedManifest && existsSync(publishedManifest)
					? readJson<{ version?: string }>(publishedManifest).version
					: undefined,
		};
	}

	return packages;
}

/**
 * Collects every problem that makes the checkout unsafe to publish under the `canary` dist-tag.
 *
 * @remarks
 * A failure to read the plan or the registry is a problem like any other, so the command refuses instead of crashing
 * with a different message.
 *
 * The plan holds only versions from the manifests of the workspace's packages that are not private, so a checkout where
 * none of them is at a canary version (one that `changeset version --snapshot canary` did not version) is refused from
 * the manifests alone, before the Changesets CLI and the registry are asked anything.
 *
 * The Changesets CLI runs on this Node rather than through `pnpm changeset`, which would start one more package manager
 * process for nothing.
 */
async function findProblems(root: string): Promise<{ problems: string[]; releases: PlannedRelease[] }> {
	const packages = readPackages(root);
	if (!Object.values(packages).some((pkg) => isCanaryVersion(pkg.version))) {
		return {
			problems: ['no package is at a canary version; run `pnpm run canary:version` first'],
			releases: [],
		};
	}

	const dir = mkdtempSync(join(tmpdir(), 'canary-plan-'));
	try {
		const file = join(dir, 'plan.json');
		try {
			const changeset = createRequire(join(root, 'package.json')).resolve('@changesets/cli/bin.js');
			execFileSync(process.execPath, [changeset, 'publish-plan', '--output', file], {
				cwd: root,
				stdio: 'inherit',
			});
		} catch (error) {
			return {
				problems: [
					`could not read the publish plan: ${error instanceof Error ? error.message : String(error)}`,
				],
				releases: [],
			};
		}

		const releases = readJson<{ plan: PlannedRelease[][] }>(file).plan.flat();
		const config = readJson<{ fixed?: string[][] }>(join(root, '.changeset', 'config.json'));
		return {
			problems: await findPlanProblems(releases, config.fixed ?? [], lookupPublishedVersion, packages),
			releases,
		};
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

/**
 * Fails unless the versioned checkout in the current directory is safe to publish under the `canary` dist-tag.
 *
 * @remarks
 * Run from the repository root after `changeset version --snapshot canary` and a build. The checks are in
 * `canary-plan.ts`.
 */
async function main(): Promise<void> {
	const { problems, releases } = await findProblems(process.cwd());
	if (problems.length > 0) {
		throw new Error(`Refusing to publish a canary:\n- ${problems.join('\n- ')}`);
	}

	console.log(`Canary plan passed: ${releases.map((release) => `${release.name}@${release.version}`).join(', ')}`);
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
});
