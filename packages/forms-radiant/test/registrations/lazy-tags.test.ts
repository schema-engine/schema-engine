import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { expect, test } from 'vitest';
import { lazyHostTag, loadLazyElements } from '@/lib/lazy-element';
import { lazySchemaFormRegistrations } from '@/registrations/lazy';

/**
 * This file imports no eager registration, which would define every host, so a host is undefined until its
 * registration loads it.
 */
const lazyRegistrations = lazySchemaFormRegistrations.filter((registration) => lazyHostTag(registration) !== undefined);

test('eight registrations of the list are lazy', () => {
	expect(lazyRegistrations).toHaveLength(8);
});

test('the list loads the module that defines the tag each view prints, all with one load', async () => {
	const field = { id: 'probe', name: 'probe', label: 'Probe', options: [{ value: 'a', label: 'A' }] };
	const print = (registration: (typeof lazyRegistrations)[number]) =>
		withRadiantServerCustomElementRenderBridge(() =>
			renderToString((registration.render as (config: typeof field) => never)(field), { mode: 'hydrate' }),
		);
	const tags = lazyRegistrations.map((registration) => lazyHostTag(registration)!);
	for (const [index, registration] of lazyRegistrations.entries()) {
		expect(print(registration), registration.$type).toContain(`<${tags[index]}`);
		expect(customElements.get(tags[index]!), registration.$type).toBeUndefined();
	}

	await loadLazyElements(lazySchemaFormRegistrations);

	for (const [index, registration] of lazyRegistrations.entries()) {
		expect(customElements.get(tags[index]!), registration.$type).toBeDefined();
		expect(print(registration), registration.$type).toContain(`<${tags[index]}`);
	}
});

const sourceDir = path.resolve(import.meta.dirname, '../../src');
const sourceFiles = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
		entry.isDirectory() ? sourceFiles(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
	);

test.each(lazyRegistrations.map((registration) => lazyHostTag(registration)!))(
	'the tag %s is written as a string once in the source and the style sheet names it',
	(tag) => {
		const code = sourceFiles(sourceDir).filter((file) => /\.tsx?$/.test(file) && !file.includes('/stories/'));
		const written = code.filter((file) => readFileSync(file, 'utf8').includes(`'${tag}'`));
		expect(written.map((file) => path.basename(file))).toHaveLength(1);
		expect(written[0]).toMatch(/\.view\.tsx$/);
		expect(code.filter((file) => readFileSync(file, 'utf8').includes(`<${tag}`))).toEqual([]);
		const css = readFileSync(path.join(sourceDir, 'styles/hosts.css'), 'utf8');
		if (tag !== 'se-submission-alert') expect(css).toContain(`${tag}:not(:defined):empty`);
	},
);
