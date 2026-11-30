import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, test } from 'vitest';

const packagesRoot = fileURLToPath(new URL('../../../', import.meta.url));
const repoRoot = path.join(packagesRoot, '..');

const loggerFiles = [
	'actions/src/logger.ts',
	'forms/src/lib/logger.ts',
	'forms-react/src/lib/logger.ts',
	'forms-radiant/src/lib/logger.ts',
].map((file) => path.join(packagesRoot, file));

/** Every `.ts` and `.tsx` file under each package's `src`, minus stories. */
function packageSources(): string[] {
	const files: string[] = [];
	for (const name of readdirSync(packagesRoot)) {
		const source = path.join(packagesRoot, name, 'src');
		for (const entry of readdirSync(source, { recursive: true, withFileTypes: true })) {
			if (!entry.isFile() || !/\.tsx?$/.test(entry.name)) continue;
			const filename = path.join(entry.parentPath, entry.name);
			if (filename.split(path.sep).includes('stories')) continue;
			files.push(filename);
		}
	}
	return files;
}

function parse(filename: string): ts.SourceFile {
	return ts.createSourceFile(filename, readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true);
}

/** Executable `console.*(...)` calls in a file. Comments and TSDoc examples are not nodes, so they do not count. */
function consoleCalls(filename: string): number {
	let count = 0;
	const visit = (node: ts.Node): void => {
		if (
			ts.isCallExpression(node) &&
			ts.isPropertyAccessExpression(node.expression) &&
			ts.isIdentifier(node.expression.expression) &&
			node.expression.expression.text === 'console'
		) {
			count += 1;
		}
		ts.forEachChild(node, visit);
	};
	visit(parse(filename));
	return count;
}

function importedModules(filename: string): string[] {
	const modules: string[] = [];
	const visit = (node: ts.Node): void => {
		if (
			(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
			node.moduleSpecifier &&
			ts.isStringLiteral(node.moduleSpecifier)
		) {
			modules.push(node.moduleSpecifier.text);
		}
		ts.forEachChild(node, visit);
	};
	visit(parse(filename));
	return modules;
}

describe('Scenario: Diagnostics are tagged console calls', () => {
	test('only the four logger files have console calls', () => {
		const withConsole = packageSources()
			.filter((filename) => consoleCalls(filename) > 0)
			.toSorted();
		expect(withConsole).toEqual(loggerFiles.toSorted());
	});

	test('the four logger files match apart from their tag', () => {
		const normalized = loggerFiles.map((filename) =>
			readFileSync(filename, 'utf8').replace(/^const TAG = '.*';$/m, "const TAG = '<tag>';"),
		);
		for (const text of normalized) expect(text).toBe(normalized[0]);
	});

	test('no source or package manifest uses @ecopages/logger', () => {
		for (const filename of packageSources()) {
			expect(importedModules(filename), filename).not.toContain('@ecopages/logger');
		}
		for (const name of readdirSync(packagesRoot)) {
			const manifest = JSON.parse(readFileSync(path.join(packagesRoot, name, 'package.json'), 'utf8')) as Record<
				string,
				Record<string, string> | undefined
			>;
			for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
				expect(manifest[field] ?? {}, `${name} ${field}`).not.toHaveProperty('@ecopages/logger');
			}
		}
	});

	test('the esbuild build defines no logger debug flag', () => {
		const build = readFileSync(path.join(repoRoot, 'scripts/esbuild-lib.ts'), 'utf8');
		expect(build).not.toContain('ECOPAGES_LOGGER_DEBUG');
	});
});
