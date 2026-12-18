import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { codeFences, SCRIPT_LANGUAGES } from './code-fences.ts';
import { findZodNamespaceReads, findZodNamespaceReadsInAll } from './zod-namespace-reads.ts';

const root = path.resolve(import.meta.dirname, '..');

const reads = (source: string): string[] => findZodNamespaceReads(source).map((read) => read.text);

test.each([
	['a namespace read of core', `import * as z from 'zod/mini';\nz.core.clone(schema);`, ['z.core']],
	['a namespace read of locales', `import * as z from 'zod/mini';\nz.config(z.locales.en());`, ['z.locales']],
	['an element access', `import * as z from 'zod/mini';\nconst core = z['core'];`, ["z['core']"]],
	['a destructuring', `import * as z from 'zod/mini';\nconst { core } = z;`, ['core']],
	['a renamed destructuring', `import * as z from 'zod/mini';\nconst { locales: all } = z;`, ['locales: all']],
	['a default import', `import z from 'zod';\nz.core.clone(schema);`, ['z.core']],
	['the named z of classic zod', `import { z } from 'zod';\nz.core.clone(schema);`, ['z.core']],
	['a renamed z', `import { z as zod } from 'zod';\nzod.locales.en();`, ['zod.locales']],
	['a named import of core', `import { core } from 'zod/mini';\ncore.clone(schema);`, ['core']],
	['a named import of locales', `import { locales } from 'zod';\nlocales.en();`, ['locales']],
	['a renamed named import', `import { core as inner } from 'zod/v4/mini';\ninner.clone(schema);`, ['inner']],
	['a locales namespace of core', `import * as c from 'zod/v4/core';\nc.locales.en();`, ['c.locales']],
	['a named re-export', `export { core } from 'zod/mini';`, ['core']],
	['a renamed re-export', `export { locales as all } from 'zod';`, ['locales as all']],
	[
		'a class that extends a member',
		`import * as z from 'zod/mini';\nclass R extends z.core.$ZodRegistry {}`,
		['z.core'],
	],
	['an instanceof', `import * as z from 'zod/mini';\nerror instanceof z.core.$ZodAsyncError;`, ['z.core']],
	['a call in a default parameter', `import * as z from 'zod/mini';\nfunction f(x = z.core.clone) {}`, ['z.core']],
])('%s is a value read', (_name, source, expected) => {
	expect(reads(source)).toEqual(expected);
});

test.each([
	['an annotation', `import * as z from 'zod/mini';\nfunction f(schema: z.core.$ZodType): void {}`],
	[
		'a type alias and a typeof',
		`import * as z from 'zod/mini';\ntype A = z.core.output<typeof schema>;\ntype B = typeof z.core;`,
	],
	['a generic constraint', `import * as z from 'zod/mini';\nfunction f<T extends z.core.$ZodType>(schema: T) {}`],
	['an as expression', `import * as z from 'zod/mini';\nconst x = schema as z.core.$ZodType;`],
	['an interface that extends', `import * as z from 'zod/mini';\ninterface S extends z.core.$ZodType {}`],
	['a class that implements', `import * as z from 'zod/mini';\nclass S implements z.core.$ZodType {}`],
	['a named type of core', `import { core } from 'zod/mini';\nfunction f(schema: core.$ZodType): void {}`],
	['a type-only import', `import type { core } from 'zod/mini';\nfunction f(schema: core.$ZodType): void {}`],
	['a type-only namespace import', `import type * as z from 'zod/mini';\ntype A = z.core.$ZodType;`],
	['a type-only re-export', `export type { core } from 'zod/mini';`],
	['the small namespaces', `import * as z from 'zod/mini';\nz.iso.date(); z.regexes.email; z.util.cloneDef(schema);`],
	[
		'named imports by name',
		`import { en } from 'zod/v4/locales';\nimport { $ZodType, clone } from 'zod/v4/core';\nz.config(en());`,
	],
	['an import never used', `import { core } from 'zod/mini';`],
	['another package', `import * as z from 'not-zod';\nz.core.clone(schema);`],
	['a local that shadows z', `import * as z from 'zod/mini';\nfunction f(z: { core: number }) { return z.core; }`],
	['a local that is not the import', `const z = { core: 1, locales: 2 };\nz.core; z.locales;`],
	['a shadowed named import', `import { core } from 'zod/mini';\nfunction f(core: number) { return core; }`],
])('%s is not a value read', (_name, source) => {
	expect(reads(source)).toEqual([]);
});

/** Each source of a batch must give the reads it has alone, whatever else is in the program and wherever it sits. */
const batchCases: [string, string[], number[]][] = [
	[
		'sources that share one program',
		[
			`import * as z from 'zod/mini';\nz.core.clone(schema);`,
			`// zod\nvar z = { core: 1 };\nz.core;`,
			`// zod\nconst nothing = 1;`,
			`import { locales } from 'zod';\nlocales.en();`,
		],
		[1, 0, 0, 1],
	],
	[
		'an ambient module beside a real import of the same specifier',
		[
			`declare module 'zod/mini' { export const core: unknown; }\nexport {};`,
			`import { core } from 'zod/mini';\ncore.clone(schema);`,
			`import * as z from 'zod/mini';\nz.locales.en();`,
		],
		[0, 1, 1],
	],
	[
		'a source given twice',
		[
			`import * as z from 'zod/mini';\nz.core.clone(schema);`,
			`import * as z from 'zod/mini';\nz.core.clone(schema);`,
		],
		[1, 1],
	],
	[
		'scripts that declare the same global name',
		[
			`// zod\nvar z = { core: 1 };\nz.core;`,
			`// zod\nvar z = { locales: 2 };\nz.locales;`,
			`import z from 'zod';\nz.core.clone(schema);`,
		],
		[0, 0, 1],
	],
];

test.each(batchCases)('a batch of %s gives each source its reads alone, in order', (_name, batch, counts) => {
	const found = findZodNamespaceReadsInAll(batch);
	expect(found).toEqual(batch.map((source) => findZodNamespaceReads(source)));
	expect(found.map((inSource) => inSource.length)).toEqual(counts);
});

test('a read names its line and member', () => {
	expect(findZodNamespaceReads(`import * as z from 'zod/mini';\n\nz.core.clone(schema);`)).toEqual([
		{ line: 3, member: 'core', text: 'z.core' },
	]);
});

interface Source {
	readonly file: string;
	readonly code: string;
	readonly offset: number;
}

let cachedSources: readonly Source[] | undefined;

/**
 * The code a reader copies: the sources of the packages, the snippets of the docs and the READMEs and skills that ship.
 *
 * @remarks
 * Found and read once for the whole file, since both scan tests use it and a second walk of the repository only
 * repeats work that is slow under load.
 */
function sources(): readonly Source[] {
	cachedSources ??= readSources();
	return cachedSources;
}

function readSources(): Source[] {
	const scripts = globSync(
		[
			'packages/*/src/**/*.{ts,tsx}',
			'apps/docs/src/lib/**/*.{ts,tsx}',
			'apps/docs/test/**/*.{ts,tsx}',
			'test-utils/skill-examples/**/*.ts',
		],
		{ cwd: root, exclude: (name) => name === 'node_modules' || name === 'dist' || name === 'generated' },
	).map((file) => ({ file, code: readFileSync(path.join(root, file), 'utf8'), offset: 0 }));
	const pages = globSync(['apps/docs/src/content/**/*.mdx', 'packages/*/README.md', 'packages/*/skill/**/*.md'], {
		cwd: root,
		exclude: (name) => name === 'node_modules',
	}).flatMap((file) =>
		codeFences(readFileSync(path.join(root, file), 'utf8'))
			.filter((fence) => SCRIPT_LANGUAGES.has(fence.lang))
			.map((fence) => ({ file, code: fence.code, offset: fence.line - 1 })),
	);
	return [...scripts, ...pages];
}

test('the scan reads every kind of source it promises', () => {
	const files = sources().map(({ file }) => file);
	for (const pattern of [
		/^packages\/forms\/src\/.+\.ts$/,
		/^packages\/forms-react\/src\/.+\.tsx$/,
		/^apps\/docs\/src\/content\/.+\.mdx$/,
		/^packages\/registry\/README\.md$/,
		/^packages\/registry\/skill\/.+\.md$/,
		/^test-utils\/skill-examples\/.+\.ts$/,
	]) {
		expect(files.some((file) => pattern.test(file))).toBe(true);
	}
});

test('no source, snippet, README or skill reads a zod namespace as a value', () => {
	const all = sources();
	const found = findZodNamespaceReadsInAll(all.map(({ code }) => code)).flatMap((inSource, index) =>
		inSource.map((read) => `${all[index]?.file}:${read.line + (all[index]?.offset ?? 0)}  ${read.text}`),
	);
	expect(found).toEqual([]);
});
