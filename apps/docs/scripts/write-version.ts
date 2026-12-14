import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const manifestPath = join(import.meta.dirname, '../../../packages/forms/package.json');
const generatedPath = join(import.meta.dirname, '../src/generated/schema-engine-version.ts');

/**
 * Writes the released version the docs header shows, read from `packages/forms/package.json`.
 *
 * @remarks
 * The published packages are versioned together, so any one of them names the release. The value is generated
 * into `src/` because the dev client transform refuses entrypoints outside it.
 */
export async function writeVersion(target = generatedPath): Promise<void> {
	const { version } = JSON.parse(await readFile(manifestPath, 'utf8')) as { version: string };
	await mkdir(dirname(target), { recursive: true });
	await writeFile(target, `export const schemaEngineVersion = ${JSON.stringify(version)};\n`);
	console.log(`[version] Wrote ${version} to ${target}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	await writeVersion();
}
