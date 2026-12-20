import { readFileSync } from 'node:fs';
import path from 'node:path';
import { measureBundle, type BundleFixture } from '@schema-engine/scripts/bundle-weight';
import { describe, expect, test } from 'vitest';

const dist = path.resolve(import.meta.dirname, '../../dist');
const entry = (file: string): string => JSON.stringify(path.join(dist, file));

/** The app an author writes: the engine and renderer from the root, and the registrations it names. */
function app(registrations: string, elements: string, from = 'registrations/elements.js'): BundleFixture {
	return {
		label: registrations,
		contents: `import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from ${entry('index.js')};
import { ${registrations} } from ${entry(from)};
console.log(createFormEngine({ elements: ${elements} }), FormRenderer);`,
		resolveDir: dist,
		splitting: true,
	};
}

const bundled = (modules: Record<string, number>, name: string): boolean =>
	Object.keys(modules).some((module) => module.includes(name));

/**
 * The bundled modules that define `<rui-tag-group>`.
 *
 * @remarks Radiant UI's build splits into chunks with hashed names, so the entry path alone cannot say whether the
 * element is in a bundle.
 */
const definingTagGroup = (modules: Record<string, number>): string[] =>
	Object.keys(modules).filter(
		(module) => module.endsWith('.js') && /\("rui-tag-group",/.test(readFileSync(path.resolve(module), 'utf8')),
	);

/** Needs `dist`, which `build:lib` writes before the tests run. */
describe('what a Radiant app bundles from dist', () => {
	test('an app that registers the input and the select holds neither the widgets of the other elements nor the debugger', async () => {
		const report = await measureBundle(
			app(
				'InputElementRegistration, SelectElementRegistration',
				'[InputElementRegistration, SelectElementRegistration]',
			),
		);

		for (const widget of [
			'form-combobox',
			'form-number',
			'form-slider',
			'form-drop-zone',
			'form-masked-input',
			'form-input-otp',
		]) {
			expect(bundled(report.modules, widget), widget).toBe(false);
		}
		for (const tool of ['form-debugger', 'agent-tool']) {
			expect(bundled(report.modules, tool), tool).toBe(false);
		}
		expect(bundled(report.modules, 'form-select')).toBe(true);
	});

	test('an app that registers the input and the select ships no tag group, whose chips only a multiple select or combobox paints', async () => {
		const report = await measureBundle(
			app(
				'InputElementRegistration, SelectElementRegistration',
				'[InputElementRegistration, SelectElementRegistration]',
			),
		);

		expect(report.reached.filter((module) => module.includes('radiant-ui/dist/components/ui/tag-group/'))).toEqual(
			[],
		);
		expect(definingTagGroup(report.modules)).toEqual([]);
		const control = await measureBundle({
			label: 'control (the tag group element)',
			contents: "import '@ecopages/radiant-ui/tag-group';",
			resolveDir: dist,
		});
		expect(definingTagGroup(control.modules)).not.toEqual([]);
	});

	test('the app of every registration with its widgets lazy has a smaller first load than the eager one, and the same code once every widget is used', async () => {
		const eager = await measureBundle(app('schemaFormRegistrations', 'schemaFormRegistrations', 'index.js'));
		const lazy = await measureBundle(
			app('lazySchemaFormRegistrations', 'lazySchemaFormRegistrations', 'registrations/lazy.js'),
		);

		expect(eager.lazyEntries.filter((chunk) => !chunk.includes('@ecopages/radiant-ui'))).toEqual([]);
		expect(lazy.minified).toBeLessThan(eager.minified - 40_000);
		expect(lazy.gzip).toBeLessThan(eager.gzip);
		expect(lazy.totalMinified).toBeGreaterThanOrEqual(eager.minified - 2_000);
		expect(lazy.totalMinified).toBeLessThan(eager.minified + 20_000);
	});

	test('an app that imports schemaFormRegistrations and not FormRenderer holds the hosts a server-rendered form needs', async () => {
		const report = await measureBundle({
			label: 'engine only',
			contents: `import { schemaFormRegistrations } from ${entry('index.js')}; console.log(schemaFormRegistrations);`,
			resolveDir: dist,
			splitting: true,
		});

		for (const host of [
			'form-renderer.script',
			'form-instance.script',
			'form-step',
			'constraint-element',
			'form-field',
		]) {
			expect(bundled(report.modules, host), host).toBe(true);
		}
	});
});
