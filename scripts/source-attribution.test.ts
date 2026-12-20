import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { onTestFinished, describe, expect, test } from 'vitest';
import { attributeBytes, decodeMappings } from './source-attribution.ts';

describe('decodeMappings', () => {
	test('reads each field as a delta from the segment before it, restarting the column on every line', () => {
		expect(decodeMappings('AAAA,IAAI;AACJ')).toEqual([
			[
				{ column: 0, source: 0, line: 0, sourceColumn: 0 },
				{ column: 4, source: 0, line: 0, sourceColumn: 4 },
			],
			[{ column: 0, source: 0, line: 1, sourceColumn: 0 }],
		]);
	});

	test('reads a segment of one field as a column with no source, and an empty line as none', () => {
		expect(decodeMappings('E;;AAAA')).toEqual([
			[{ column: 2 }],
			[],
			[{ column: 0, source: 0, line: 0, sourceColumn: 0 }],
		]);
	});

	test('reads a negative delta and a quantity of more than one digit', () => {
		expect(decodeMappings('AAAA,gBAAgB;AAAA,CAChB')[0]?.[1]).toEqual({
			column: 16,
			source: 0,
			line: 0,
			sourceColumn: 16,
		});
		expect(decodeMappings('AAAA,CAAD')[0]?.[1]).toEqual({ column: 1, source: 0, line: 0, sourceColumn: -1 });
	});
});

/** A package that was built to chunks with `sourcemap: 'external'`, which leaves no link from a chunk to its map. */
async function builtPackage(files: Record<string, string>): Promise<string> {
	const directory = realpathSync(mkdtempSync(join(tmpdir(), 'source-attribution-')));
	onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
	mkdirSync(join(directory, 'src'));
	for (const [name, text] of Object.entries(files)) writeFileSync(join(directory, 'src', name), text);
	await build({
		absWorkingDir: directory,
		entryPoints: ['src/entry.ts'],
		outdir: 'dist',
		bundle: true,
		format: 'esm',
		sourcemap: 'external',
		logLevel: 'silent',
	});
	return directory;
}

describe('attributeBytes', () => {
	const files = {
		'entry.ts': "import { heavy } from './heavy'; import { light } from './light'; console.log(heavy(), light());",
		'heavy.ts': `export const heavy = () => '${'h'.repeat(400)}';`,
		'light.ts': "export const light = () => 'l';",
	};

	test('gives the bytes of a bundle of a built package to the files it was built from, through the map beside each chunk', async () => {
		const directory = await builtPackage(files);
		const bundled = await build({
			stdin: {
				contents: `import './dist/entry.js';`,
				resolveDir: directory,
				sourcefile: 'fixture.ts',
			},
			bundle: true,
			write: false,
			minify: true,
			format: 'esm',
			sourcemap: 'external',
			outdir: join(directory, 'out'),
			logLevel: 'silent',
		});
		const code = bundled.outputFiles.find((file) => file.path.endsWith('.js'))?.text ?? '';
		const map = JSON.parse(bundled.outputFiles.find((file) => file.path.endsWith('.map'))?.text ?? '{}');
		const bytes = attributeBytes(code, map, join(directory, 'out'));
		const named = Object.fromEntries(
			Object.entries(bytes).map(([file, size]) => [file.slice(directory.length + 1), size]),
		);
		expect(Object.keys(named).toSorted()).toEqual(['src/entry.ts', 'src/heavy.ts', 'src/light.ts']);
		expect(named['src/heavy.ts']).toBeGreaterThan(400);
		expect(named['src/light.ts']).toBeLessThan(60);
	});

	test('leaves a file that has no map beside it as the file it is', async () => {
		const directory = await builtPackage(files);
		rmSync(join(directory, 'dist', 'entry.js.map'));
		const bundled = await build({
			stdin: { contents: `import './dist/entry.js';`, resolveDir: directory, sourcefile: 'fixture.ts' },
			bundle: true,
			write: false,
			minify: true,
			format: 'esm',
			sourcemap: 'external',
			outdir: join(directory, 'out'),
			logLevel: 'silent',
		});
		const code = bundled.outputFiles.find((file) => file.path.endsWith('.js'))?.text ?? '';
		const map = JSON.parse(bundled.outputFiles.find((file) => file.path.endsWith('.map'))?.text ?? '{}');
		const bytes = attributeBytes(code, map, join(directory, 'out'));
		expect(Object.keys(bytes).map((file) => file.slice(directory.length + 1))).toEqual(['dist/entry.js']);
	});
});
