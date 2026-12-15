import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import manifest from '../../../packages/forms-react/package.json';
import { writeVersion } from './write-version';

test('writes the version the packages are released at', async () => {
	const folder = await mkdtemp(join(tmpdir(), 'docs-version-'));
	try {
		const target = join(folder, 'version.ts');
		await writeVersion(target);
		expect(await readFile(target, 'utf8')).toBe(`export const schemaEngineVersion = "${manifest.version}";\n`);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
});
