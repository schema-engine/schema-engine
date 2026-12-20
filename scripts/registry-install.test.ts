import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
	BASES,
	SHADCN_VERSION,
	SMOKE_PACKAGES,
	addTargets,
	appDir,
	catalogVersion,
	PLAYWRIGHT_VERSION,
	countTypeErrors,
	dirProblem,
	inputTypes,
	itemsOf,
	overridesYaml,
	packedFile,
	parseArgs,
	passed,
	pointDependenciesAtFiles,
	readVitestCounts,
	smokeOutcome,
	summarize,
	typesInSource,
	type Options,
} from './registry-install.ts';

const root = join(import.meta.dirname, '..');
const catalog = JSON.parse(readFileSync(join(root, 'registry.json'), 'utf8')) as {
	items: { name: string; registryDependencies?: string[] }[];
};
const radix: Options = { base: BASES[1]!, source: 'checkout', dir: '/work' };

describe('parseArgs', () => {
	test('reads the base, the source and the folder, and ignores the separator pnpm passes', () => {
		expect(parseArgs(['--', '--base', 'aria', '--source', 'published', '--dir', '/x'], '/default')).toEqual({
			base: BASES[2],
			source: 'published',
			dir: '/x',
		});
	});

	test('takes the checkout and the default folder when they are left out', () => {
		expect(parseArgs(['--base', 'base'], '/default')).toEqual({
			base: BASES[0],
			source: 'checkout',
			dir: '/default',
		});
	});

	test.each([
		[[]],
		[['--base', 'vue']],
		[['--base', 'radix', '--source', 'main']],
		[['--base']],
		[['--bse', 'radix']],
	])('refuses %j, so a typo never runs the wrong check', (argv) => {
		expect(() => parseArgs(argv, '/default')).toThrow();
	});
});

describe('the items of a base', () => {
	test.each(BASES.map((base) => [base.id, base] as const))('%s names items the catalog has', (_, base) => {
		const names = catalog.items.map((item) => item.name);
		expect(itemsOf(base).filter((name) => !names.includes(name))).toEqual([]);
	});

	test('the checkout adds the files shadcn built, and the published run adds the address a user types', () => {
		expect(addTargets(radix)).toEqual([
			'/work/registry/schema-form-radix.json',
			'/work/registry/schema-engine-form-recipes-radix.json',
		]);
		expect(addTargets({ ...radix, source: 'published' })).toEqual([
			'schema-engine/schema-engine/schema-form-radix',
			'schema-engine/schema-engine/schema-engine-form-recipes-radix',
		]);
	});

	test('two sources and two bases never share an app folder', () => {
		const folders = BASES.flatMap((base) =>
			(['checkout', 'published'] as const).map((source) => appDir({ base, source, dir: '/work' })),
		);
		expect(new Set(folders).size).toBe(6);
	});
});

describe('pointDependenciesAtFiles', () => {
	test('moves a dependency of this registry to its built file and leaves a shadcn one alone', () => {
		const item = {
			name: 'x',
			registryDependencies: ['schema-engine/schema-engine/schema-engine-form-input', 'button'],
		};

		expect(pointDependenciesAtFiles(item, '/work/registry')).toEqual({
			name: 'x',
			registryDependencies: ['/work/registry/schema-engine-form-input.json', 'button'],
		});
	});

	test('drops the release ref of an address, since the built file is the working tree', () => {
		const item = {
			name: 'x',
			registryDependencies: [
				'schema-engine/schema-engine/schema-engine-form-input#@schema-engine/registry@0.10.0',
			],
		};

		expect(pointDependenciesAtFiles(item, '/work/registry').registryDependencies).toEqual([
			'/work/registry/schema-engine-form-input.json',
		]);
	});

	test('leaves an item with no dependencies without any', () => {
		const item: { name: string; registryDependencies?: string[] } = { name: 'x' };

		expect(pointDependenciesAtFiles(item, '/work/registry')).toEqual({
			name: 'x',
			registryDependencies: undefined,
		});
	});
});

describe('the versions the smoke test installs', () => {
	test('come from the catalog of the workspace or the root manifest, so they move with the repository', () => {
		const workspace = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
		const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
			devDependencies: Record<string, string>;
		};
		const missing = SMOKE_PACKAGES.filter(
			(name) => (catalogVersion(workspace, name) ?? manifest.devDependencies[name]) === undefined,
		);
		expect(missing).toEqual([]);
	});

	test('reads a quoted and an unquoted catalog entry, and stops at the end of the block', () => {
		const yaml =
			"packages:\n  - a\n\ncatalog:\n  vitest: ^5.1.1\n  '@vitest/browser': ^5.2.0 # note\nother:\n  zod: ^4\n";
		expect(catalogVersion(yaml, 'vitest')).toBe('^5.1.1');
		expect(catalogVersion(yaml, '@vitest/browser')).toBe('^5.2.0');
		expect(catalogVersion(yaml, 'zod')).toBeUndefined();
	});

	test('pins the shadcn CLI and Playwright to one exact version each', () => {
		expect(SHADCN_VERSION).toMatch(/^\d+\.\d+\.\d+$/u);
		expect(PLAYWRIGHT_VERSION).toMatch(/^\d+\.\d+\.\d+$/u);
	});
});

describe('overridesYaml', () => {
	test('overrides each package with its tarball', () => {
		expect(
			overridesYaml({ '@schema-engine/forms': '/p/forms.tgz', '@schema-engine/layout': '/p/layout.tgz' }),
		).toBe(
			"\noverrides:\n  '@schema-engine/forms': file:/p/forms.tgz\n  '@schema-engine/layout': file:/p/layout.tgz\n",
		);
	});
});

describe('reading the output of a tool', () => {
	test('counts the errors of tsc and not the lines that continue one', () => {
		const output = [
			"src/a.tsx(1,1): error TS2322: Type 'x' is not assignable.",
			"  Type 'y' is not assignable to type 'z'.",
			"src/b.tsx(2,2): error TS7006: Parameter 'p' implicitly has an 'any' type.",
		].join('\n');
		expect(countTypeErrors(output)).toBe(2);
		expect(countTypeErrors('')).toBe(0);
	});

	test('reads the counts of a Vitest run, and nothing from a run whose test file did not load', () => {
		expect(readVitestCounts(' Test Files  1 failed (1)\n      Tests  4 failed | 15 passed (19)\n')).toEqual({
			passed: 15,
			failed: 4,
		});
		expect(readVitestCounts('      Tests  19 passed (19)\n')).toEqual({ passed: 19, failed: 0 });
		expect(readVitestCounts('      Tests  no tests\n')).toBeUndefined();
		expect(readVitestCounts('')).toBeUndefined();
	});
});

describe('the verdict of a run', () => {
	const run = { base: BASES[1]!, source: 'checkout' as const, typeErrors: 0, smokeFailed: 0, smokePassed: 19 };

	test('passes only with no type error and no failed case', () => {
		expect(passed(run)).toBe(true);
		expect(passed({ ...run, typeErrors: 1 })).toBe(false);
		expect(passed({ ...run, smokeFailed: 1 })).toBe(false);
		expect(passed({ ...run, smokeFailed: 'did not run' })).toBe(false);
	});

	test('says what failed in one line', () => {
		expect(summarize(run)).toBe('[pass] radix (checkout): 0 type errors, smoke 19 passed, 0 failed');
		expect(summarize({ ...run, typeErrors: 27, smokeFailed: 'did not run' })).toBe(
			'[fail] radix (checkout): 27 type errors, smoke did not run (the test file failed to load)',
		);
	});
});

describe('the smoke test', () => {
	test('has a case for every input the catalog installs, and for nothing it does not', () => {
		const source = readFileSync(join(import.meta.dirname, 'registry-install', 'app-smoke.tsx'), 'utf8');
		const covered = typesInSource(source).filter((type) => type !== 'submit');

		expect(covered.toSorted()).toEqual(inputTypes(catalog).toSorted());
	});

	test('reads the types of the catalog, not of the names that share their prefix', () => {
		expect(inputTypes(catalog)).toContain('date-range');
		expect(inputTypes(catalog)).not.toContain('field');
		expect(inputTypes(catalog)).not.toContain('submit-button');
	});
});

describe('smokeOutcome', () => {
	const allPassed = '      Tests  19 passed (19)\n';

	test('reads the counts of a clean run', () => {
		expect(smokeOutcome(0, allPassed)).toEqual({ smokeFailed: 0, smokePassed: 19 });
		expect(smokeOutcome(1, '      Tests  4 failed | 15 passed (19)\n')).toEqual({
			smokeFailed: 4,
			smokePassed: 15,
		});
	});

	test('fails a run that exits non-zero with every case passed, as Vitest does for an unhandled error', () => {
		const outcome = smokeOutcome(1, `${allPassed} Errors  1 error\n`);

		expect(outcome).toEqual({ smokeFailed: 'unhandled errors', smokePassed: 19 });
		expect(passed({ base: BASES[1]!, source: 'checkout', typeErrors: 0, ...outcome })).toBe(false);
		expect(summarize({ base: BASES[1]!, source: 'checkout', typeErrors: 0, ...outcome })).toBe(
			'[fail] radix (checkout): 0 type errors, smoke 19 passed, but Vitest reported errors outside the cases',
		);
	});

	test('says the smoke test did not run when there are no counts', () => {
		expect(smokeOutcome(1, '      Tests  no tests\n')).toEqual({ smokeFailed: 'did not run', smokePassed: 0 });
	});
});

describe('dirProblem', () => {
	const repo = '/home/work/schema-engine';

	test.each([
		['the repository', repo],
		['a folder in it', `${repo}/registry`],
		['a folder below it', `${repo}/a/b`],
		['its parent', '/home/work'],
		['the root', '/'],
	])('refuses %s, since a run deletes under its folder', (_, dir) => {
		expect(dirProblem(dir, repo)).toMatch(/--dir/u);
	});

	test.each([['/tmp/run'], ['/home/work/_temp/registry-install'], ['/home/work/schema-engine-two']])(
		'accepts %s, a sibling of the repository',
		(dir) => {
			expect(dirProblem(dir, repo)).toBeUndefined();
		},
	);
});

describe('packedFile', () => {
	test('reads the tarball from the JSON pnpm prints, ignoring text before it', () => {
		expect(packedFile('npm warn x\n{"name":"a","filename":"/p/a-1.tgz","files":[]}\n')).toBe('/p/a-1.tgz');
	});

	test('refuses output with no filename', () => {
		expect(() => packedFile('nothing')).toThrow(/no filename/u);
		expect(() => packedFile('{"name":"a"}')).toThrow(/no filename/u);
	});
});
