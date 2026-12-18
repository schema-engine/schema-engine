import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { measureBundle } from './bundle-weight.ts';

const scripts = import.meta.dirname;
const lazy = `export const load = process.env.NODE_ENV !== 'production' ? () => import('./code-fences.ts') : null;`;
const measure = (define: Record<string, string> | undefined) =>
	measureBundle({ label: 'lazy', contents: lazy, resolveDir: scripts, splitting: true, define });

describe('measureBundle reports the output graph', () => {
	test('a module reached through a dynamic import is the entry of a chunk that loads later', async () => {
		const report = await measure({ 'process.env.NODE_ENV': '"development"' });
		expect(report.lazyEntries.map((entry) => path.basename(entry))).toEqual(['code-fences.ts']);
		expect(report.reached.some((module) => module.endsWith('code-fences.ts'))).toBe(true);
	});

	test('a module behind a branch the define removes is not reached', async () => {
		const report = await measure({ 'process.env.NODE_ENV': '"production"' });
		expect(report.lazyEntries).toEqual([]);
		expect(report.reached.some((module) => module.endsWith('code-fences.ts'))).toBe(false);
	});
});
