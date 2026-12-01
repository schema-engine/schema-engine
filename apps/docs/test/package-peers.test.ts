import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';

const packagesRoot = join(import.meta.dirname, '../../../packages');

interface Manifest {
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	peerDependencies?: Record<string, string>;
}

const manifestOf = (name: string): Manifest =>
	JSON.parse(readFileSync(join(packagesRoot, name, 'package.json'), 'utf8')) as Manifest;

/** The Schema Engine packages each package takes as peers, so the app installs each of them once. */
const SHARED_PEERS: Record<string, string[]> = {
	registry: [],
	actions: ['registry'],
	layout: ['registry'],
	forms: ['actions', 'layout', 'registry'],
	'forms-react': ['forms', 'layout'],
	'forms-radiant': ['forms', 'layout', 'registry'],
};

const scoped = (names: string[]) => names.map((name) => `@schema-engine/${name}`).toSorted();
const siblingsOf = (record: Record<string, string> | undefined) =>
	Object.keys(record ?? {})
		.filter((name) => name.startsWith('@schema-engine/') && name !== '@schema-engine/scripts')
		.toSorted();

function sourceFiles(directory: string): string[] {
	return readdirSync(directory).flatMap((entry) => {
		const path = join(directory, entry);
		return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|tsx)$/.test(path) ? [path] : [];
	});
}

const importedSiblings = (name: string): string[] => [
	...new Set(
		sourceFiles(join(packagesRoot, name, 'src')).flatMap((file) =>
			[...readFileSync(file, 'utf8').matchAll(/from '(@schema-engine\/[a-z-]+)(?:\/[^']*)?'/g)].map(
				(match) => match[1]!,
			),
		),
	),
];

describe.each(Object.entries(SHARED_PEERS))('%s', (name, peers) => {
	const manifest = manifestOf(name);

	test('takes the Schema Engine packages it shares with the app as peers, never as dependencies', () => {
		expect(siblingsOf(manifest.peerDependencies)).toEqual(scoped(peers));
		expect(siblingsOf(manifest.dependencies)).toEqual([]);
	});

	test('keeps each peer as a devDependency for its own tests, in the range the peer declares', () => {
		for (const peer of scoped(peers)) {
			expect(manifest.devDependencies?.[peer], peer).toMatch(/^workspace:[*^]$/);
			expect(manifest.peerDependencies?.[peer], peer).toBe('workspace:^');
		}
	});

	test('imports no Schema Engine package that it does not take as a peer', () => {
		const owned = new Set([`@schema-engine/${name}`, ...Object.keys(manifest.peerDependencies ?? {})]);
		expect(importedSiblings(name).filter((sibling) => !owned.has(sibling))).toEqual([]);
	});
});

/** The folder a package resolves `@schema-engine/<shared>` to: the nearest `node_modules` above it that holds one. */
function installedAt(from: string, shared: string): string {
	for (let folder = join(packagesRoot, from); folder !== dirname(folder); folder = dirname(folder)) {
		const candidate = join(folder, 'node_modules', '@schema-engine', shared);
		if (existsSync(candidate)) return realpathSync(candidate);
	}
	throw new Error(`${from} resolves no @schema-engine/${shared}`);
}

test('each shared package resolves to one copy from every package that takes it as a peer', () => {
	for (const shared of ['registry', 'layout', 'actions']) {
		const copies = Object.entries(SHARED_PEERS)
			.filter(([, peers]) => peers.includes(shared))
			.map(([name]) => installedAt(name, shared));
		expect(copies.length, shared).toBeGreaterThan(0);
		expect(new Set(copies).size, shared).toBe(1);
	}
});
