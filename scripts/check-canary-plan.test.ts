import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { onTestFinished, test } from 'vitest';
import { findPlanProblems, publishedVersionOf, type PlannedRelease } from './canary-plan.ts';

const root = resolve(import.meta.dirname, '..');
const version = '0.7.1-canary-20261204221742-2e6bfd4';
const groups = [['@schema-engine/registry', '@schema-engine/actions', '@schema-engine/forms']];
const published = async () => '0.7.0';

function release(name: string, overrides: Partial<PlannedRelease> = {}): PlannedRelease {
	return { kind: 'publish', name, version, ...overrides };
}

const platform = ['@schema-engine/registry', '@schema-engine/actions', '@schema-engine/forms'].map((name) =>
	release(name),
);

/**
 * The environment without `GIT_*` variables, so the fixture's `git` calls never act on an outer repository when a git
 * hook runs this file.
 */
const cleanGitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));

/**
 * `cleanGitEnv` plus a registry that refuses connections at once, so a child process never reaches npm and never retries.
 *
 * @remarks
 * `canary:check` asks the registry whether each package is published. Pointing it at a closed port makes that read fail,
 * which is the case the command must refuse, and keeps the tests independent of the network.
 *
 * `changeset publish-plan` asks `pnpm info` for each package. pnpm 10 hands that to npm, which reads `npm_config_*`;
 * pnpm 11 and later answer it themselves and read only `pnpm_config_*`, so without those they would ask the public
 * registry. With both set, the plan is the step that meets the closed port on every pnpm version.
 */
const hermeticEnv = {
	...cleanGitEnv,
	npm_config_registry: 'http://127.0.0.1:9',
	npm_config_fetch_retries: '0',
	pnpm_config_registry: 'http://127.0.0.1:9',
	pnpm_config_fetch_retries: '0',
};

test('a whole canary group has no problems', async () => {
	assert.deepEqual(await findPlanProblems(platform, groups, published), []);
});

test('an empty plan is refused', async () => {
	assert.deepEqual(await findPlanProblems([], groups, published), ['nothing to publish']);
});

test('a stable version is refused, so a skipped snapshot step cannot publish it under canary', async () => {
	const stable = platform.map((entry) => ({ ...entry, version: '0.7.1' }));
	const problems = await findPlanProblems(stable, groups, published);

	assert.equal(problems.length, 3);
	assert.match(problems[0], /@schema-engine\/registry@0\.7\.1 is not a canary version/);
});

test('a group that is only partly in the plan, or at two versions, is refused', async () => {
	const partial = platform.slice(0, 2);
	assert.deepEqual(await findPlanProblems(partial, groups, published), [
		'@schema-engine/forms are in a fixed group with @schema-engine/registry but not in the plan',
	]);

	const split = [
		...platform.slice(0, 2),
		release('@schema-engine/forms', { version: '0.7.1-canary-20261204221800-abcdef0' }),
	];
	assert.match((await findPlanProblems(split, groups, published))[0], /planned at different versions/);
});

test('a package with no published version is refused, so its first publish is a release', async () => {
	const lookup = async (name: string) => (name === '@schema-engine/layout' ? undefined : '0.7.0');

	assert.deepEqual(await findPlanProblems([release('@schema-engine/layout')], groups, lookup), [
		'@schema-engine/layout has no published version; its first publish must be a release, not a canary',
	]);
});

test('a publishConfig.tag is refused, since it would override the canary tag', async () => {
	const problems = await findPlanProblems([release('@schema-engine/layout')], groups, published, {
		'@schema-engine/layout': { publishConfig: { tag: 'latest' } },
	});

	assert.deepEqual(problems, ['@schema-engine/layout sets publishConfig.tag, which would override the canary tag']);
});

test('a package that publishes from a directory must have been built at the planned version', async () => {
	const stale = { publishConfig: { directory: 'dist' }, publishedDirectoryVersion: '0.7.0' };
	const missing = { publishConfig: { directory: 'dist' } };
	const current = { publishConfig: { directory: 'dist' }, publishedDirectoryVersion: version };

	assert.match(
		(
			await findPlanProblems([release('@schema-engine/registry')], groups, published, {
				'@schema-engine/registry': stale,
			})
		)[0],
		/publishes from dist, which holds 0\.7\.0, not 0\.7\.1-canary/,
	);
	assert.match(
		(
			await findPlanProblems([release('@schema-engine/registry')], groups, published, {
				'@schema-engine/registry': missing,
			})
		)[0],
		/which holds no package\.json/,
	);
	assert.deepEqual(
		(await findPlanProblems(platform, groups, published, { '@schema-engine/registry': current })).filter(
			(problem) => problem.includes('dist'),
		),
		[],
	);
});

test('an empty answer from npm reads as unpublished', async () => {
	const lookup = async () => undefined;

	assert.match(
		(await findPlanProblems([release('@schema-engine/layout')], groups, lookup))[0],
		/has no published version/,
	);
});

test('an unreadable registry fails the check closed', async () => {
	const lookup = async () => {
		throw new Error('network down');
	};

	assert.deepEqual(await findPlanProblems([release('@schema-engine/layout')], groups, lookup), [
		'could not check whether @schema-engine/layout is published: network down',
	]);
});

test('npm view throws, not answers unpublished, when the registry cannot be read', () => {
	const refused = {
		status: 1,
		stdout: '',
		stderr: 'npm error code ECONNREFUSED\nnpm error connect ECONNREFUSED 127.0.0.1:9',
	};

	assert.throws(
		() => publishedVersionOf('@fixture/a', refused),
		/npm view @fixture\/a version failed[\s\S]*127\.0\.0\.1:9/,
	);
});

test('npm view answers the published version, and unpublished for a 404 or an empty answer', () => {
	assert.equal(publishedVersionOf('@fixture/a', { status: 0, stdout: '0.7.0\n', stderr: '' }), '0.7.0');
	assert.equal(publishedVersionOf('@fixture/a', { status: 0, stdout: '', stderr: '' }), undefined);
	assert.equal(
		publishedVersionOf('@fixture/a', {
			status: 1,
			stdout: '',
			stderr: 'npm error code E404\nnpm error 404 Not Found',
		}),
		undefined,
	);
});

/**
 * Builds a workspace shaped like this repository's in a git repository and runs the repository's Changesets CLI in it.
 *
 * @param groupVersion - The version of the fixed group `@fixture/a` and `@fixture/b`, for a checkout that starts out
 * versioned.
 * @param outside - Manifests of more packages by directory, such as `tools/d`, outside `packages/`. The workspace lists
 * `apps/*` and `tools/*` too, written in other forms the YAML allows.
 */
function snapshotWorkspace(
	changesets: Record<string, string>,
	groupVersion = '0.7.0',
	outside: Record<string, Record<string, unknown>> = {},
) {
	const dir = mkdtempSync(join(tmpdir(), 'canary-snapshot-'));
	const write = (file: string, content: unknown) => {
		mkdirSync(dirname(join(dir, file)), { recursive: true });
		writeFileSync(join(dir, file), typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
	};

	write('package.json', { name: 'root', private: true });
	write('pnpm-workspace.yaml', "packages:\n  - packages/*\n\n  - apps/*\n  - 'tools/*' # outside packages/\n");
	write('.changeset/config.json', {
		changelog: false,
		commit: false,
		fixed: [['@fixture/a', '@fixture/b']],
		access: 'public',
		baseBranch: 'next',
		updateInternalDependencies: 'patch',
		snapshot: { useCalculatedVersion: true, prereleaseTemplate: '{tag}-{datetime}-{commit-short}' },
	});
	write('packages/a/package.json', { name: '@fixture/a', version: groupVersion });
	write('packages/b/package.json', {
		name: '@fixture/b',
		version: groupVersion,
		peerDependencies: { '@fixture/a': 'workspace:^' },
	});
	write('packages/c/package.json', {
		name: '@fixture/c',
		version: '0.7.0',
		peerDependencies: { '@fixture/a': 'workspace:^' },
	});
	for (const [directory, manifest] of Object.entries(outside)) {
		write(`${directory}/package.json`, manifest);
	}

	for (const [name, body] of Object.entries(changesets)) {
		write(`.changeset/${name}.md`, body);
	}

	symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'));

	const git = (...args: string[]) =>
		execFileSync(
			'git',
			['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args],
			{
				cwd: dir,
				encoding: 'utf8',
				env: cleanGitEnv,
			},
		);
	git('init', '-q');
	git('add', '.');
	git('commit', '-q', '-m', 'fixture');

	return {
		dir,
		commit: git('rev-parse', '--short=7', 'HEAD').trim(),
		changeset: (...args: string[]) =>
			execFileSync('node', [join(root, 'node_modules/@changesets/cli/bin.js'), ...args], {
				cwd: dir,
				encoding: 'utf8',
				env: hermeticEnv,
				stdio: ['ignore', 'pipe', 'pipe'],
			}),
		run: (command: string, args: string[]) =>
			execFileSync(command, args, {
				cwd: dir,
				encoding: 'utf8',
				env: hermeticEnv,
				stdio: ['ignore', 'pipe', 'pipe'],
			}),
		manifest: (pkg: string) => JSON.parse(readFileSync(join(dir, 'packages', pkg, 'package.json'), 'utf8')),
	};
}

test('changeset version --snapshot canary moves a fixed group to one calculated canary version and leaves other packages alone', () => {
	const { dir, changeset, commit, manifest } = snapshotWorkspace({
		pending: '---\n"@fixture/a": patch\n---\n\nA change.\n',
	});
	onTestFinished(() => rmSync(dir, { recursive: true, force: true }));

	changeset('version', '--snapshot', 'canary');

	assert.match(manifest('a').version, new RegExp(`^0\\.7\\.1-canary-\\d{14}-${commit}$`, 'u'));
	assert.equal(manifest('b').version, manifest('a').version);
	assert.equal(manifest('c').version, '0.7.0');
});

test('changeset version --snapshot exits non-zero with no pending changeset', () => {
	const { dir, changeset, manifest } = snapshotWorkspace({});
	onTestFinished(() => rmSync(dir, { recursive: true, force: true }));

	assert.throws(
		() => changeset('version', '--snapshot', 'canary'),
		(error: { stderr?: string; stdout?: string }) =>
			/No unreleased changesets found/.test(`${error.stdout}${error.stderr}`),
	);
	assert.equal(manifest('a').version, '0.7.0');
});

test('an empty changeset versions nothing', () => {
	const { dir, changeset, manifest } = snapshotWorkspace({ empty: '---\n---\n' });
	onTestFinished(() => rmSync(dir, { recursive: true, force: true }));

	changeset('version', '--snapshot', 'canary');

	assert.equal(manifest('a').version, '0.7.0');
});

test('the canary:check command fails, and says why, when the checkout was not versioned as a canary', () => {
	const { dir, run } = snapshotWorkspace({ pending: '---\n"@fixture/a": patch\n---\n\nA change.\n' });
	onTestFinished(() => rmSync(dir, { recursive: true, force: true }));

	assert.throws(
		() => run('node', [join(root, 'scripts/check-canary-plan.ts')]),
		(error: { status?: number; stderr?: string }) =>
			error.status === 1 &&
			/Refusing to publish a canary:\n- no package is at a canary version/.test(error.stderr ?? ''),
	);
});

/**
 * The one test that meets a real registry client: the plan step's `pnpm info` against the closed port of `hermeticEnv`.
 *
 * @remarks
 * Only `@fixture/d`, outside `packages/`, is at a canary version, so reaching the plan at all shows the workspace read
 * found it. The port refuses at once and retries are off, so the time is that of starting the processes.
 */
test('the canary:check command reads a package outside packages/, and refuses when the registry cannot be read', () => {
	const { dir, run } = snapshotWorkspace({}, '0.7.0', { 'tools/d': { name: '@fixture/d', version } });
	onTestFinished(() => rmSync(dir, { recursive: true, force: true }));

	assert.throws(
		() => run('node', [join(root, 'scripts/check-canary-plan.ts')]),
		(error: { status?: number; stdout?: string; stderr?: string }) =>
			error.status === 1 &&
			/Refusing to publish a canary/.test(error.stderr ?? '') &&
			/could not read the publish plan/.test(error.stderr ?? '') &&
			/127\.0\.0\.1:9/.test(`${error.stdout}${error.stderr}`),
	);
});

test('the canary:check command does not count a private package at a canary version', () => {
	const { dir, run } = snapshotWorkspace({}, '0.7.0', {
		'apps/site': { name: '@fixture/site', version, private: true },
	});
	onTestFinished(() => rmSync(dir, { recursive: true, force: true }));

	assert.throws(
		() => run('node', [join(root, 'scripts/check-canary-plan.ts')]),
		(error: { status?: number; stderr?: string }) =>
			error.status === 1 && /no package is at a canary version/.test(error.stderr ?? ''),
	);
});

test('the snapshot config produces the canary version format', () => {
	const config = JSON.parse(readFileSync(join(root, '.changeset/config.json'), 'utf8')) as {
		snapshot?: { useCalculatedVersion?: boolean; prereleaseTemplate?: string };
	};

	assert.equal(config.snapshot?.useCalculatedVersion, true);
	assert.equal(config.snapshot?.prereleaseTemplate, '{tag}-{datetime}-{commit-short}');
});

/**
 * Returns the text of one top-level job in `release.yml`.
 */
function jobBlock(workflow: string, job: string): string {
	const match = new RegExp(`^    ${job}:\\n((?:(?:        .*)?\\n)+)`, 'mu').exec(workflow);
	assert.ok(match, `job ${job} is missing from release.yml`);
	return match[0];
}

test('release.yml publishes canaries only from a manual dispatch on next, behind CI, with provenance and without touching latest', () => {
	const workflow = readFileSync(join(root, '.github/workflows/release.yml'), 'utf8');
	const scripts = (
		JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
	).scripts;

	assert.doesNotMatch(workflow, /^\s+pull_request/mu, 'a pull request must never reach a publish job');
	assert.equal(scripts['canary:version'], 'changeset version --snapshot canary');

	const gate = jobBlock(workflow, 'canary-gate');
	assert.match(gate, /if: github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/next'/);
	assert.match(gate, /cancel-in-progress: true/);
	assert.match(gate, /--branch next/);
	assert.match(gate, /--exit-status/);
	assert.match(gate, /"\$conclusion" != "success"/);
	assert.match(gate, /timeout-minutes: \d+/);
	assert.doesNotMatch(gate, /id-token/);

	const canary = jobBlock(workflow, 'canary');
	assert.match(canary, /needs: canary-gate/);
	assert.match(canary, /if: github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/next' && /);
	assert.match(canary, /needs\.canary-gate\.outputs\.pending == 'true'/);
	assert.match(canary, /cancel-in-progress: false/);
	assert.match(canary, /timeout-minutes: \d+/);
	assert.match(canary, /id-token: write/);
	assert.match(canary, /NPM_CONFIG_PROVENANCE: true/);
	assert.match(canary, /pnpm run canary:version/);
	assert.match(canary, /pnpm run canary:check/);
	assert.match(canary, /pnpm changeset publish --tag canary --no-git-tag/);
	assert.doesNotMatch(canary, /changesets\/action|--tag latest|git push/);
});
