import { join, resolve } from 'node:path';
import { measureBundle } from '@schema-engine/scripts/bundle-weight';
import { describe, expect, test } from 'vitest';

const formsDirectory = resolve(import.meta.dirname, '../..');
const index = JSON.stringify(join(formsDirectory, 'src/index.ts'));

const bundle = (label: string, names: string) =>
	measureBundle({
		label,
		contents: `import { ${names} } from ${index}; console.log(${names});`,
		resolveDir: formsDirectory,
	});

/**
 * The code that parses, checks and runs derivations reaches an app only through `defineDerivation`, which hangs it on the
 * registration. An engine reads it from the registrations it was given, so an app with none bundles none of it.
 */
describe('a browser bundle holds the derivation code only for an app that imports defineDerivation', () => {
	test.each(['createFormEngine', 'createFormRuntime', 'createFormEngine, createFormRuntime'])(
		'%s does not',
		async (names) => {
			const report = await bundle(names, names);
			expect(report.minified).toBeGreaterThan(0);
			expect(report.derivationCode).toBe(false);
		},
	);

	test('createFormEngine with defineDerivation does, so the measurement can see it', async () => {
		const report = await bundle('with defineDerivation', 'createFormEngine, defineDerivation');
		expect(report.derivationCode).toBe(true);
	});
});

/**
 * The markers are text that the modules of the derivation code hold, and a bundle can hold a module with none of it: the
 * part of the evaluator that checks inputs has no message of its own.
 */
describe('a browser bundle that holds one module of the derivation code', () => {
	const only = (name: string, label: string) =>
		measureBundle({
			label,
			contents: `import { createFormEngine } from ${index}; import { ${name} } from ${JSON.stringify(join(formsDirectory, 'src/derivations/evaluate.ts'))}; console.log(createFormEngine, ${name});`,
			resolveDir: formsDirectory,
		});

	test('is seen as holding derivation code, by the module the bytes came from and not by what the module says', async () => {
		const report = await only('prepareInputs', 'createFormEngine with the input check of the evaluator');
		expect(report.derivationCode).toBe(true);
		expect(report.derivationModules).toEqual(['src/derivations/evaluate.ts']);
	});

	test('is not mistaken for an app that has none when the module is shaken out', async () => {
		const report = await measureBundle({
			label: 'createFormEngine and an unused import of the evaluator',
			contents: `import { createFormEngine } from ${index}; import { prepareInputs } from ${JSON.stringify(join(formsDirectory, 'src/derivations/evaluate.ts'))}; void prepareInputs; console.log(createFormEngine);`,
			resolveDir: formsDirectory,
		});
		expect(report.derivationCode).toBe(false);
		expect(report.derivationModules).toEqual([]);
	});
});
