import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, test } from 'vitest';
import { entryExportNames } from '../../../../test-utils/entry-exports';
import {
	bundlePublishedEntry,
	consumerImports,
	consumerResolves,
	type ConsumerImportResult,
	scriptEntryKeys,
	specifierOf,
} from '../../../../test-utils/renderer-entries';

/**
 * Reads the published package the way an app does: through its `exports` map, in a fresh process, with no tsconfig
 * `paths` and no vitest alias. It needs `dist`, which `build:lib` writes before the tests run.
 */
const packageDir = path.resolve(import.meta.dirname, '../..');

const scriptKeys = scriptEntryKeys(packageDir);
const removedEntries = ['/contexts', '/components/form-debugger', '/global.css'];
const stylesheets = ['debugger.css', 'global.css'];

/** Each case imports the built package in a fresh Node process, which can outlast the default 5s on a loaded CI runner. */
const CONSUMER_PROCESS_TIMEOUT = 30_000;

describe('a consumer of the published package', { timeout: CONSUMER_PROCESS_TIMEOUT }, () => {
	let imported: Record<string, ConsumerImportResult>;
	let resolved: Record<string, ConsumerImportResult>;
	beforeAll(async () => {
		const importing = consumerImports(packageDir, [
			...scriptKeys.map((key) => specifierOf(packageDir, key)),
			...removedEntries.map((subpath) => `@schema-engine/forms-react${subpath}`),
		]);
		const resolving = consumerResolves(
			packageDir,
			stylesheets.map((stylesheet) => `@schema-engine/forms-react/${stylesheet}`),
		);
		entryExportNames(packageDir, '.', 'values');
		[imported, resolved] = await Promise.all([importing, resolving]);
	});

	test.each(scriptKeys)('imports %s and gets the names the source entry exports', (key) => {
		expect(imported[specifierOf(packageDir, key)]).toEqual({
			exports: entryExportNames(packageDir, key, 'values'),
		});
	});

	test.each(removedEntries)('is refused the removed entry %s', (subpath) => {
		expect(imported[`@schema-engine/forms-react${subpath}`]).toEqual({ error: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
	});

	test('resolves the debugger stylesheet to a file and not the old global stylesheet', () => {
		const file = resolved['@schema-engine/forms-react/debugger.css']?.exports?.[0];
		expect(file).toBeDefined();
		expect(existsSync(fileURLToPath(file!))).toBe(true);
		expect(resolved['@schema-engine/forms-react/global.css']).toEqual({ error: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
	});

	test('bundles the built dist, not the source the tsconfig paths map the package name to', async () => {
		const { inputs } = await bundlePublishedEntry(
			packageDir,
			`export * from '@schema-engine/forms-react/primitives';`,
		);
		expect(inputs.length).toBeGreaterThan(0);
		expect(inputs.filter((file) => !file.startsWith('dist/'))).toEqual([]);
	});

	test('bundles the debugger only when it imports the debugger entry', async () => {
		const root = await bundlePublishedEntry(packageDir, `export * from '@schema-engine/forms-react';`);
		const debug = await bundlePublishedEntry(packageDir, `export * from '@schema-engine/forms-react/debugger';`);
		expect(root.code).not.toContain('form-debugger');
		expect(debug.code).toContain('form-debugger');
	});
});
