import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

const packagesDir = resolve(import.meta.dirname, '..', 'packages');
const packages = readdirSync(packagesDir);

test.each(packages)('the npm tarball of %s ships its CHANGELOG.md', (name) => {
	const output = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
		cwd: join(packagesDir, name),
		encoding: 'utf8',
	});
	const [{ files }] = JSON.parse(output) as [{ files: { path: string }[] }];

	expect(files.map(({ path }) => path)).toContain('CHANGELOG.md');
});
