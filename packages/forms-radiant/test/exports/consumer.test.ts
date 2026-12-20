import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, test } from 'vitest';
import { codeFences } from '../../../../scripts/code-fences';
import { entryExportNames } from '../../../../test-utils/entry-exports';
import {
	bundlePublishedEntry,
	bundlePublishedStyles,
	consumerImports,
	consumerResolves,
	type ConsumerImportResult,
	scriptEntryKeys,
	specifierOf,
} from '../../../../test-utils/renderer-entries';

/**
 * Reads the published package the way an app does: through its `exports` map, in a fresh process, with no tsconfig
 * `paths` and no vitest alias. It needs `dist`, which `build:lib` writes before the tests run.
 */
const packageDir = path.resolve(import.meta.dirname, '../..');
const SERVER_BOOT = '@ecopages/radiant/server/install-ssr-runtime';

const docsPages = path.resolve(packageDir, '../../apps/docs/src/content/docs/forms-radiant');

/** The code of the one fence of a docs page that has the title (when given) and holds the text, as a reader copies it. */
function docsFence(page: string, title: string | undefined, holds: string): string {
	const fences = codeFences(readFileSync(path.join(docsPages, page), 'utf8')).filter(
		(fence) => (title === undefined || fence.meta.includes(`title="${title}"`)) && fence.code.includes(holds),
	);
	if (fences.length !== 1)
		throw new Error(`${page} has ${fences.length} fences titled ${title} that hold ${holds}, expected one.`);
	return fences[0]?.code ?? '';
}

/** A snippet with the imports of its sibling snippets dropped, for a test that joins the snippets into one module. */
const withoutLocalImports = (code: string): string => code.replace(/^import .* from '\.\/[^']+';\n/gm, '');

const manifest = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8')) as {
	dependencies: Record<string, string>;
};

/** The libraries a Radiant app must not have to install for this package: a phone, a mask and a flag library. */
const FORBIDDEN_LIBRARIES = /(^|[/@])(libphonenumber-js|imask|country-flag-icons)([/@\s:]|$)/;

const forbiddenLibraries = (names: readonly string[]): string[] =>
	names.filter((name) => FORBIDDEN_LIBRARIES.test(name));

/**
 * The packages the lockfile resolves as the package's own runtime `dependencies`.
 *
 * @remarks
 * Read from the package's importer section of the workspace lockfile, which lists direct dependencies only, not
 * what they pull in.
 */
function lockedPackages(): string[] {
	const lock = readFileSync(path.resolve(packageDir, '../../pnpm-lock.yaml'), 'utf8');
	const start = lock.indexOf('\n  packages/forms-radiant:');
	const end = lock.indexOf('\n  packages/', start + 1);
	const importer = lock.slice(start, end < 0 ? undefined : end);
	const runtime = importer.slice(0, importer.indexOf('devDependencies:'));
	return [...runtime.matchAll(/^\s{6}(\S+):$/gm)].map((match) => match[1]!.replaceAll("'", ''));
}

/** The custom elements of the built-in shells and blocks, which only the built-in recipes load. */
const BUILT_IN_RECIPE_TAGS = [
	'se-step-header',
	'se-step-indicators',
	'se-wizard-actions',
	'se-form-actions',
	'se-minimal-progress',
	'se-split-screen-side',
];

/** The built module of the host one control's field renders in. */
const CONTROL_HOST_MODULE = /\/form-[a-z-]+\.host\.js$/;

/** The hosts every server-rendered form needs on the client, whatever elements its engine registers. */
const FORM_HOST_TAGS = ['se-form-renderer', 'se-form-instance', 'se-form-step', 'se-constraint', 'se-field'];

const scriptKeys = scriptEntryKeys(packageDir);
const removedEntries = ['/hooks', '/contexts'];
const stylesheets = ['index.css', 'debugger.css'];

describe('a consumer of the published package', () => {
	let imported: Record<string, ConsumerImportResult>;
	let resolved: Record<string, ConsumerImportResult>;
	beforeAll(async () => {
		const importing = consumerImports(
			packageDir,
			[
				...scriptKeys.map((key) => specifierOf(packageDir, key)),
				...removedEntries.map((subpath) => `@schema-engine/forms-radiant${subpath}`),
			],
			{ bootstrap: SERVER_BOOT },
		);
		const resolving = consumerResolves(
			packageDir,
			stylesheets.map((stylesheet) => `@schema-engine/forms-radiant/${stylesheet}`),
		);
		entryExportNames(packageDir, '.', 'values');
		[imported, resolved] = await Promise.all([importing, resolving]);
	});

	test.each(scriptKeys)(
		'imports %s on a server after the boot import and gets the names the source entry exports',
		(key) => {
			expect(imported[specifierOf(packageDir, key)]).toEqual({
				exports: entryExportNames(packageDir, key, 'values'),
			});
		},
	);

	test.each(removedEntries)('is refused the removed entry %s', (subpath) => {
		expect(imported[`@schema-engine/forms-radiant${subpath}`]).toEqual({ error: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
	});

	test.each(stylesheets)('resolves %s to a file', (stylesheet) => {
		const file = resolved[`@schema-engine/forms-radiant/${stylesheet}`]?.exports?.[0];
		expect(file).toBeDefined();
		expect(existsSync(fileURLToPath(file!))).toBe(true);
	});
});

describe('a bundle of the published package', () => {
	test('reads the built dist, not the source the tsconfig paths map the package name to', async () => {
		const script = await bundlePublishedEntry(
			packageDir,
			`export * from '@schema-engine/forms-radiant/primitives';`,
		);
		const styles = await bundlePublishedStyles(packageDir, `@import '@schema-engine/forms-radiant/index.css';`);
		for (const { inputs } of [script, styles]) {
			expect(inputs.length).toBeGreaterThan(0);
			expect(inputs.filter((file) => !file.startsWith('dist/'))).toEqual([]);
		}
	});

	test('binding a recipe loads no built-in shell or block, no debugger and no input host', async () => {
		const bundle = await bundlePublishedEntry(
			packageDir,
			`import { defineRecipe } from '@schema-engine/forms-radiant/primitives'; console.log(defineRecipe);`,
		);
		for (const tag of [...BUILT_IN_RECIPE_TAGS, 'se-form-debugger', 'se-masked-input']) {
			expect(bundle.code, tag).not.toContain(tag);
		}
	});

	test('/primitives without defineControlField holds no control host', async () => {
		const bundle = await bundlePublishedEntry(
			packageDir,
			`import { FieldGroup, defineRecipe } from '@schema-engine/forms-radiant/primitives'; console.log(FieldGroup, defineRecipe);`,
		);
		expect(bundle.inputs.filter((file) => CONTROL_HOST_MODULE.test(file))).toEqual([]);
		expect(bundle.code).not.toContain('defineControlField');
	});

	test('defineControlField holds the hosts and no Radiant UI control or built-in element', async () => {
		const radiantUi = (inputs: readonly string[]) => inputs.filter((file) => file.includes('radiant-ui/dist/'));
		const [defining, field, numericRange] = await Promise.all(
			[
				`import { defineControlField } from '@schema-engine/forms-radiant/primitives'; console.log(defineControlField);`,
				`import { FieldGroup, defineRecipe } from '@schema-engine/forms-radiant/primitives'; console.log(FieldGroup, defineRecipe);`,
				`import { createNumericRange } from '@ecopages/radiant-ui/helpers'; console.log(createNumericRange);`,
			].map((source) => bundlePublishedEntry(packageDir, source, { bundleDependencies: true })),
		);
		expect(defining!.inputs.filter((file) => CONTROL_HOST_MODULE.test(file))).toHaveLength(5);
		expect(
			defining!.inputs.filter(
				(file) => /dist\/elements\/inputs\/form-[a-z-]+\.js$/.test(file) && !/\.(host|view)\.js$/.test(file),
			),
		).toEqual([]);
		const needed = new Set([...radiantUi(field!.inputs), ...radiantUi(numericRange!.inputs)]);
		expect(needed.size).toBeGreaterThan(0);
		expect(radiantUi(defining!.inputs).filter((file) => !needed.has(file))).toEqual([]);
	});

	test('the built-in recipes do hold their blocks, so the check above can fail', async () => {
		const bundle = await bundlePublishedEntry(
			packageDir,
			`import { radiantRecipes } from '@schema-engine/forms-radiant'; console.log(radiantRecipes);`,
		);
		for (const tag of BUILT_IN_RECIPE_TAGS) expect(bundle.code, tag).toContain(tag);
	});

	test('one registration loads only its own element, with no mask or drop-zone code', async () => {
		const bundle = await bundlePublishedEntry(
			packageDir,
			`import { InputElementRegistration } from '@schema-engine/forms-radiant/registrations'; console.log(InputElementRegistration);`,
		);
		expect(bundle.inputs).toContain('dist/elements/inputs/form-input.js');
		for (const unwanted of [
			'imask',
			'dist/lib/mask-options.js',
			'dist/elements/inputs/form-masked-input.js',
			'dist/elements/inputs/form-drop-zone.js',
		]) {
			expect(
				bundle.inputs.filter((file) => file.includes(unwanted)),
				unwanted,
			).toEqual([]);
		}
		for (const tag of ['se-masked-input', 'se-drop-zone']) {
			expect(bundle.code, tag).not.toContain(tag);
		}
	});

	test('the registrations of the root hold every element, so the check above can fail', async () => {
		const bundle = await bundlePublishedEntry(
			packageDir,
			`import { schemaFormRegistrations } from '@schema-engine/forms-radiant'; console.log(schemaFormRegistrations);`,
		);
		for (const element of ['form-masked-input', 'form-drop-zone']) {
			expect(bundle.inputs, element).toContain(`dist/elements/inputs/${element}.js`);
		}
		for (const tag of ['se-masked-input', 'se-drop-zone']) {
			expect(bundle.code, tag).toContain(tag);
		}
	});

	test('an engine of a few registrations from the root factory loads only those elements', async () => {
		const bundle = await bundlePublishedEntry(
			packageDir,
			`import { createFormEngine } from '@schema-engine/forms'; import { FormRenderer } from '@schema-engine/forms-radiant'; import { InputElementRegistration, SelectElementRegistration } from '@schema-engine/forms-radiant/registrations'; console.log(createFormEngine({ elements: [InputElementRegistration, SelectElementRegistration] }), FormRenderer);`,
		);
		expect(bundle.inputs).toContain('dist/elements/inputs/form-select.js');
		expect(bundle.inputs.filter((file) => /mask|drop-zone|imask/.test(file))).toEqual([]);
		for (const tag of [...FORM_HOST_TAGS, 'se-select']) {
			expect(bundle.code, tag).toContain(tag);
		}
		for (const tag of ['se-masked-input', 'se-drop-zone', ...BUILT_IN_RECIPE_TAGS]) {
			expect(bundle.code, tag).not.toContain(tag);
		}
	});

	test('passing one recipe loads its blocks and not the blocks of the others', async () => {
		const bundle = await bundlePublishedEntry(
			packageDir,
			`import { createFormEngine } from '@schema-engine/forms'; import { WizardRecipe } from '@schema-engine/forms-radiant'; console.log(createFormEngine({ recipes: [WizardRecipe] }));`,
		);
		for (const tag of ['se-step-header', 'se-step-indicators', 'se-wizard-actions']) {
			expect(bundle.code, tag).toContain(tag);
		}
		for (const tag of ['se-minimal-progress', 'se-form-actions']) {
			expect(bundle.code, tag).not.toContain(tag);
		}
	});

	test('a clean consumer of every element installs and bundles no phone, mask or flag library', async () => {
		const bundle = await bundlePublishedEntry(
			packageDir,
			`import { createFormEngine } from '@schema-engine/forms'; import { schemaFormRegistrations } from '@schema-engine/forms-radiant'; console.log(createFormEngine({ elements: schemaFormRegistrations }));`,
			{ bundleDependencies: true },
		);

		expect(bundle.inputs.some((file) => file.includes('radiant-ui/dist/'))).toBe(true);
		expect(forbiddenLibraries(bundle.inputs)).toEqual([]);
		expect(forbiddenLibraries(lockedPackages())).toEqual([]);
		expect(forbiddenLibraries(Object.keys(manifest.dependencies))).toEqual([]);
	});

	test('the same check finds a library in a bundle that holds one, so it can fail', () => {
		const inputs = ['dist/index.js', 'node_modules/imask/esm/index.js', 'node_modules/libphonenumber-js/index.js'];

		expect(forbiddenLibraries(inputs)).toEqual([inputs[1], inputs[2]]);
		expect(forbiddenLibraries(['country-flag-icons'])).toEqual(['country-flag-icons']);
	});

	test('importing the root for its effect alone still registers the form hosts', async () => {
		const bundle = await bundlePublishedEntry(packageDir, `import '@schema-engine/forms-radiant';`);
		for (const tag of FORM_HOST_TAGS) {
			expect(bundle.code, tag).toContain(tag);
		}
	});

	test('the documented server-rendered page binds an engine of the lazy registrations and loads the form hosts', async () => {
		const engineModule = docsFence('server-rendering.mdx', 'form-engine.ts', 'registrations/lazy');
		const bind = docsFence('server-rendering.mdx', 'bind-engine.ts', 'formEngine');
		const bundle = await bundlePublishedEntry(packageDir, `${engineModule}\n${withoutLocalImports(bind)}`);

		for (const tag of FORM_HOST_TAGS) {
			expect(bundle.code, tag).toContain(tag);
		}
	});

	test('the documented engine of a few named registrations loads the form hosts once the page binds it', async () => {
		const engineModule = docsFence(
			'getting-started.mdx',
			undefined,
			'InputElementRegistration, SelectElementRegistration }',
		);
		const bind = docsFence('server-rendering.mdx', 'bind-engine.ts', 'formEngine');
		const bundle = await bundlePublishedEntry(
			packageDir,
			`${engineModule.replace('export const engine', 'export const formEngine')}\n${withoutLocalImports(bind)}`,
		);

		for (const tag of FORM_HOST_TAGS) {
			expect(bundle.code, tag).toContain(tag);
		}
	});

	test('everything the root exports holds no debugger', async () => {
		const bundle = await bundlePublishedEntry(packageDir, `export * from '@schema-engine/forms-radiant';`);
		expect(bundle.code).toContain('se-masked-input');
		expect(bundle.code).not.toContain('se-form-debugger');
	});

	test('the debugger entry holds the debugger', async () => {
		const bundle = await bundlePublishedEntry(packageDir, `export * from '@schema-engine/forms-radiant/debugger';`);
		expect(bundle.code).toContain('se-form-debugger');
	});

	test('index.css holds no debugger rule and debugger.css holds it', async () => {
		const app = await bundlePublishedStyles(packageDir, `@import '@schema-engine/forms-radiant/index.css';`);
		const debug = await bundlePublishedStyles(packageDir, `@import '@schema-engine/forms-radiant/debugger.css';`);
		expect(app.code).not.toContain('.se-form-debugger');
		expect(debug.code).toContain('.se-form-debugger');
	});
});
