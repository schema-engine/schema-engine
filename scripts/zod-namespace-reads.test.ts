import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { findZodNamespaceReads } from './zod-namespace-reads.ts';

const root = path.resolve(import.meta.dirname, '..');

const reads = (source: string): string[] =>
	findZodNamespaceReads(`import * as z from 'zod/mini';\n${source}`, 'fixture.ts').map((read) => read.text);

test('a value read of core, locales, regexes or util is found', () => {
	expect(
		reads(`
			z.clone(schema);
			z.core.clone(schema);
			z.config(z.locales.en());
			class Registry extends z.core.$ZodRegistry {}
			const caught = error instanceof z.core.$ZodAsyncError;
			z.regexes.email.test(value);
			z.util.cloneDef(schema);
		`),
	).toEqual([
		'z.core.clone',
		'z.locales.en',
		'z.core.$ZodRegistry',
		'z.core.$ZodAsyncError',
		'z.regexes.email',
		'z.util.cloneDef',
	]);
});

test('a type position, a small namespace and a named import are not reads', () => {
	expect(
		reads(`
			import { en } from 'zod/v4/locales';
			import { $ZodType } from 'zod/v4/core';
			function isMini(schema: z.core.$ZodType): schema is z.ZodMiniType { return true; }
			type Output = z.core.output<typeof schema>;
			type Registry = typeof z.core.$ZodType;
			z.config(en());
			const date = z.iso.date();
			const known = schema instanceof $ZodType;
		`),
	).toEqual([]);
});

test('a name other than z is read through the import that binds it', () => {
	expect(
		findZodNamespaceReads(
			"import * as zm from 'zod/mini';\nconst z = { core: 1 };\nzm.core.clone(schema);\nz.core;\n",
			'fixture.ts',
		).map((read) => read.text),
	).toEqual(['zm.core.clone']);
});

/** The code a reader copies: the sources of the packages, the snippets of the docs and the READMEs and skills that ship. */
function sources(): { file: string; code: string; offset: number }[] {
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
	}).flatMap((file) => {
		const page = readFileSync(path.join(root, file), 'utf8');
		return [...page.matchAll(/```(?:ts|tsx)[^\n]*\n([\s\S]*?)```/g)].map((match) => ({
			file,
			code: match[1] ?? '',
			offset: page.slice(0, match.index).split('\n').length,
		}));
	});
	return [...scripts, ...pages];
}

test('no source, snippet, README or skill reads a zod namespace as a value', () => {
	const found = sources().flatMap(({ file, code, offset }) =>
		findZodNamespaceReads(code, file).map((read) => `${file}:${read.line + offset}  ${read.text}`),
	);
	expect(found).toEqual([]);
});
