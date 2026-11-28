import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildLib } from '@schema-engine/scripts/esbuild-lib';
import { afterEach, expect, test, vi } from 'vitest';

const contexts = vi.hoisted(() => ({ live: 0 }));
const watchers = vi.hoisted(() => ({ open: 0 }));

vi.mock('esbuild', async (importOriginal) => {
	const esbuild = await importOriginal<typeof import('esbuild')>();
	return {
		...esbuild,
		context: async (...args: Parameters<typeof esbuild.context>) => {
			const created = await esbuild.context(...args);
			contexts.live += 1;
			const dispose = created.dispose.bind(created);
			let disposed = false;
			created.dispose = async () => {
				if (!disposed) contexts.live -= 1;
				disposed = true;
				await dispose();
			};
			return created;
		},
	};
});

vi.mock('node:fs', async (importOriginal) => {
	const fs = await importOriginal<typeof import('node:fs')>();
	return {
		...fs,
		watch: (...args: Parameters<typeof fs.watch>) => {
			const watcher = fs.watch(...args);
			watchers.open += 1;
			const close = watcher.close.bind(watcher);
			let closed = false;
			watcher.close = () => {
				if (!closed) watchers.open -= 1;
				closed = true;
				close();
			};
			return watcher;
		},
	};
});

/** Long enough for a replacement build that survived `stop` to be created, which takes a few milliseconds. */
const SETTLE_MS = 300;

const folders: string[] = [];
const stops: Array<() => Promise<void>> = [];

afterEach(async () => {
	for (const stop of stops.splice(0)) await stop();
	for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function project(files: Record<string, string>): string {
	const cwd = mkdtempSync(path.join(tmpdir(), 'preserve-modules-'));
	folders.push(cwd);
	for (const [file, text] of Object.entries(files)) {
		mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
		writeFileSync(path.join(cwd, file), text);
	}
	return cwd;
}

test('a build emits one file per source module and keeps imports between them relative', async () => {
	const cwd = project({
		'src/entry.ts': `import { helper } from './lib/helper.js';\nexport const value = helper();\n`,
		'src/lib/helper.ts': `export const helper = () => 1;\n`,
		'src/lib/unreached.ts': `export const unreached = 2;\n`,
	});

	await buildLib({ cwd, entryGlobs: ['src/entry.ts'], preserveModules: true });

	expect(readFileSync(path.join(cwd, 'dist/entry.js'), 'utf8')).toContain(`from "./lib/helper.js"`);
	expect(existsSync(path.join(cwd, 'dist/lib/helper.js'))).toBe(true);
	expect(existsSync(path.join(cwd, 'dist/lib/unreached.js'))).toBe(true);
});

test('a watch build emits a helper that an existing module starts to import', async () => {
	const cwd = project({
		'src/entry.ts': `export const value = 1;\n`,
	});
	let builds = 0;
	let onBuild: () => void = () => {};
	const handle = await buildLib({
		cwd,
		entryGlobs: ['src/entry.ts'],
		preserveModules: true,
		watch: true,
		onEnd: () => {
			builds += 1;
			onBuild();
		},
	});
	stops.push(async () => handle?.stop());
	const built = (count: number) =>
		new Promise<void>((resolve) => {
			onBuild = () => {
				if (builds >= count && existsSync(path.join(cwd, 'dist/added.js'))) resolve();
			};
		});

	const emitted = built(2);
	writeFileSync(path.join(cwd, 'src/added.ts'), `export const added = 2;\n`);
	writeFileSync(path.join(cwd, 'src/entry.ts'), `import { added } from './added.js';\nexport const value = added;\n`);
	await emitted;

	expect(readFileSync(path.join(cwd, 'dist/entry.js'), 'utf8')).toContain(`from "./added.js"`);
});

test('a watch build emits a new module that nothing imports yet', async () => {
	const cwd = project({
		'src/entry.ts': `export const value = 1;\n`,
	});
	let onBuild: () => void = () => {};
	const handle = await buildLib({
		cwd,
		entryGlobs: ['src/entry.ts'],
		preserveModules: true,
		watch: true,
		onEnd: () => onBuild(),
	});
	stops.push(async () => handle?.stop());
	const emitted = new Promise<void>((resolve) => {
		onBuild = () => {
			if (existsSync(path.join(cwd, 'dist/lonely.js'))) resolve();
		};
	});

	writeFileSync(path.join(cwd, 'src/lonely.ts'), `export const lonely = 3;\n`);
	await emitted;

	expect(readFileSync(path.join(cwd, 'dist/lonely.js'), 'utf8')).toContain('lonely');
});

test('stop when a rebuild ends with a new module leaves no build running', async () => {
	const cwd = project({
		'src/entry.ts': `export const value = 1;\n`,
	});
	let armed = false;
	let stopping: Promise<void> | undefined;
	const handle = await buildLib({
		cwd,
		entryGlobs: ['src/entry.ts'],
		preserveModules: true,
		watch: true,
		onEnd: () => {
			if (!armed || stopping) return;
			writeFileSync(path.join(cwd, 'src/late.ts'), `export const late = 3;\n`);
			stopping = handle?.stop();
		},
	});
	stops.push(async () => handle?.stop());

	armed = true;
	writeFileSync(path.join(cwd, 'src/entry.ts'), `export const value = 2;\n`);
	await vi.waitUntil(() => stopping !== undefined);
	await stopping;
	await new Promise((settle) => setTimeout(settle, SETTLE_MS));

	expect(contexts.live).toBe(0);
});

test('a watch build whose first setup fails closes its directory watcher and leaves no build running', async () => {
	const cwd = project({ 'src/entry.ts': `export const value = 1;\n` });
	const failing = {
		name: 'fails-on-setup',
		setup() {
			throw new Error('setup failed');
		},
	};

	await expect(
		buildLib({ cwd, entryGlobs: ['src/entry.ts'], preserveModules: true, watch: true, plugins: [failing] }),
	).rejects.toThrow('setup failed');

	expect(watchers.open).toBe(0);
	expect(contexts.live).toBe(0);
});

test('a replacement build that fails to set up leaves the running build to stop cleanly', async () => {
	const cwd = project({ 'src/entry.ts': `export const value = 1;\n` });
	let setups = 0;
	const failsAfterFirst = {
		name: 'fails-after-first-setup',
		setup() {
			setups += 1;
			if (setups > 1) throw new Error('replacement setup failed');
		},
	};
	const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
	const handle = await buildLib({
		cwd,
		entryGlobs: ['src/entry.ts'],
		preserveModules: true,
		watch: true,
		plugins: [failsAfterFirst],
	});

	writeFileSync(path.join(cwd, 'src/added.ts'), `export const added = 2;\n`);
	await vi.waitFor(() => expect(setups).toBeGreaterThan(1));
	await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

	await expect(handle?.stop()).resolves.toBeUndefined();
	expect(contexts.live).toBe(0);
	expect(watchers.open).toBe(0);
	expect(errors).toHaveBeenCalled();
	errors.mockRestore();
});
