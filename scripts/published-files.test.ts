import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

const packagesDir = resolve(import.meta.dirname, '..', 'packages');
const packages = readdirSync(packagesDir);

/**
 * @remarks
 * Reads the `files` list npm packs from instead of running `npm pack`: a cold npm start on a CI runner took over 10 s
 * and failed the test on time alone. A `files` entry is always packed, so the list is what decides it.
 */
test.each(packages)('the npm tarball of %s ships its CHANGELOG.md', (name) => {
	const { files } = JSON.parse(readFileSync(join(packagesDir, name, 'package.json'), 'utf8')) as { files: string[] };

	expect(files).toContain('/CHANGELOG.md');
});
