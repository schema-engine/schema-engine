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
