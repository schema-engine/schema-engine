import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

const distDir = path.resolve(import.meta.dirname, '../../dist');

function scriptsOf(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const file = path.join(dir, entry.name);
		if (entry.isDirectory()) return scriptsOf(file);
		return entry.name.endsWith('.js') ? [file] : [];
	});
}

/**
 * Every module that defines an element is built from decorators, which the compiler lowers with a set of helpers.
 * The helpers are about 1.5 KB minified and an app that renders one form loads a dozen such modules, so a copy in
 * each module is bytes the app pays a dozen times. It needs `dist`, which `build:lib` writes before the tests run.
 */
test('the decorator helpers are defined once in dist and the modules that use them import them', () => {
	const definers = scriptsOf(distDir).filter((file) => /^var __decoratorStart\b/m.test(readFileSync(file, 'utf8')));

	expect(definers.map((file) => path.relative(distDir, file))).toHaveLength(1);
	expect(path.basename(definers[0] ?? '')).toMatch(/^chunk-/);
});
