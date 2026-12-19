import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import {
	checkPageSnippets,
	checkSiteSnippets,
	docsPageIds,
	isTypeScriptFence,
	parseCodeBlocks,
	readPage,
	titledFiles,
	type InstalledModules,
	type SnippetFailure,
} from './snippet-harness';
import { INSTALLED_BARREL, readExamples } from './example-format';
import { guideHelpers } from './helper-files';

vi.setConfig({ testTimeout: 120_000 });

interface AllowedFence {
	page: string;
	/** The heading the fences sit under; every TypeScript fence under it on the page is allowed. */
	heading: string;
	reason: string;
}

const DECLARATION_REASON = 'Restates the package signatures and declarations it documents; they are not modules.';

/** The headings of a page whose fences restate declarations, each with the same reason. */
const declarations = (page: string, headings: string[]): AllowedFence[] =>
	headings.map((heading) => ({ page, heading, reason: DECLARATION_REASON }));

/**
 * Fences that are fragments on purpose. A fence that is not listed here must compile.
 *
 * @remarks
 * An entry names the heading its fences sit under, so a fence added under another heading has to compile and cannot
 * break silently. A page that restates declarations lists each heading of them.
 */
const ALLOWED_FENCES: AllowedFence[] = [
	{
		page: 'actions/concepts',
		heading: 'Context',
		reason: 'Shows the call the dispatcher makes inside itself, which is not a module.',
	},
	{
		page: 'forms-react/api-reference',
		heading: 'Engine factory',
		reason: "Imports the app's own list of widgets and its own recipe, which the page does not define.",
	},
	{
		page: 'forms-react/layouts',
		heading: 'Default shadcn registry recipes',
		reason: 'Imports the barrels the shadcn command copies into the app, which do not exist before it runs.',
	},
	{
		page: 'forms-react/getting-started',
		heading: 'Create the engine',
		reason: 'Imports the barrels that the shadcn command copies into the app, which do not exist before it runs.',
	},
	{
		page: 'registry/overview',
		heading: 'The registration types',
		reason: 'Restates the package declarations, with the Standard Schema import left out.',
	},
	{
		page: 'registry/overview',
		heading: 'What createRegistry guarantees',
		reason: 'The package signature, which a snippet cannot declare again.',
	},
	{
		page: 'layout/overview',
		heading: 'Escape hatches',
		reason: 'An object literal that shows the properties of a form, not a module.',
	},
	{
		page: 'forms-react/components',
		heading: '',
		reason: 'Imports the barrel the shadcn command copies into the app, which does not exist before it runs.',
	},
	{
		page: 'forms-react/components',
		heading: 'Own them',
		reason: 'Imports the barrel the shadcn command copies into the app, which does not exist before it runs.',
	},
	{
		page: 'forms-react/components',
		heading: 'See them',
		reason: 'Imports the barrel the shadcn command copies into the app, which does not exist before it runs.',
	},
	...declarations('actions/api-reference', [
		'parseActions',
		'actionIdentities',
		'ActionDispatcher',
		'ActionRegistration',
		'ActionDispatchInput',
		'ActionMetadata',
		'ActionDispatchResult',
		'ActionSequenceEntry, ParsedAction and ParsedActionSequence',
		'ActionHandler',
		'defineAction',
	]),
	{
		page: 'forms/api-reference',
		heading: 'The JSON Schema entry',
		reason: 'Calls the functions on the engine the page built above, which is not a module.',
	},
	...declarations('forms/api-reference', [
		'createFormEngine',
		'defineInput / defineStatic',
		'FormEngine',
		'RecipeRegistration',
	]),
	...declarations('registry/api-reference', [
		'createRegistry',
		'bindRegistry',
		'isStandardSchema',
		'assertStandardSchema',
		'safeParseStandardSchema',
		'standardSchema',
		'safeParseNode',
		'safeParseTree',
		'exportTreeSchema',
		'formatIssuePath',
		'repeatedIdentityIssues',
		'createMutableRegistry',
		'BaseRegistration',
		'ComponentRegistration',
		'ComponentMetadata',
		'Brand',
		'JSON Schema subpath',
		'YAML subpath',
	]),
];

/**
 * The files a page tells the reader to have, as `./<name>` modules.
 *
 * @remarks
 * `registrations` and `engine` are the Radiant setup of the Forms Radiant getting started page; the others are files
 * that a guide page imports without defining them. Helpers (`*.helper.ts` in the guide sources) are added to every
 * page by {@link appFor}.
 */
const APP: Record<string, string> = {
	'registrations.ts': "export { schemaFormRegistrations as elements } from '@schema-engine/forms-radiant';",
	'engine.ts': `import { createFormEngine } from '@schema-engine/forms';
import { radiantRecipes, schemaFormRegistrations } from '@schema-engine/forms-radiant';
export const engine = createFormEngine({ elements: schemaFormRegistrations, recipes: radiantRecipes });`,
	'postal-code.ts': `import * as z from 'zod/mini';
export const postalCode = {
	$type: 'postalCode',
	schema: z.object({ type: z.literal('postalCode'), message: z.optional(z.string()) }),
	metadata: { name: 'Postal code' },
	category: 'string',
	handler: () => z.string(),
} as const;`,
	'react-quick-start.react.tsx': readFileSync(
		join(import.meta.dirname, '../src/lib/guide-sources/react-quick-start.react.tsx'),
		'utf8',
	),
	'react-widgets.react.tsx': readFileSync(
		join(import.meta.dirname, '../src/lib/guide-sources/react-widgets.react.tsx'),
		'utf8',
	),
};

/** The pages whose titled files a page imports without defining them: it continues from them. */
const CONTINUES: Record<string, string[]> = {
	'schema-engine/serialized-documents': ['schema-engine/quick-start'],
	'actions/sequences-and-cancellation': ['actions/overview'],
	'forms/constraints': ['forms/getting-started'],
	'forms/validation': ['forms/getting-started'],
	'forms/actions': ['forms/getting-started'],
	'forms/validation-custom': ['forms/getting-started'],
	'renderer-authors/runtime': ['renderer-authors/write-a-renderer'],
	'renderer-authors/state-container': ['renderer-authors/write-a-renderer'],
	'renderer-authors/native-validity': ['renderer-authors/write-a-renderer'],
};

/** The helpers of the example a page of Examples shows, which sit in the folder of the example. */
const EXAMPLE_HELPERS = Object.fromEntries(
	readExamples().map((example) => [
		`examples/${example.id}`,
		Object.fromEntries(example.helpers.map((helper) => [helper.name, helper.source])),
	]),
);

const appFor = (page: string): Record<string, string> => ({
	...APP,
	...guideHelpers(),
	...EXAMPLE_HELPERS[page],
	...Object.assign({}, ...(CONTINUES[page] ?? []).map(titledFiles)),
});

/** The pages whose files import the registration barrel of the installed shadcn registry, which the docs app stands in for. */
const installedFor = (page: string): InstalledModules =>
	page.startsWith('examples/') || page === 'forms-react/other-react-state'
		? { [INSTALLED_BARREL]: 'src/lib/installed-components/registrations.ts' }
		: {};

const isAllowed = (page: string, heading: string): boolean =>
	ALLOWED_FENCES.some((entry) => entry.page === page && entry.heading === heading);

let siteFailures: SnippetFailure[] | undefined;

/** The fences of every docs page that do not compile, allowed or not, checked once for the tests of this file. */
const failuresOfSite = (): SnippetFailure[] =>
	(siteFailures ??= checkSiteSnippets(
		docsPageIds().map((page) => ({
			page,
			text: readPage(page),
			app: appFor(page),
			installed: installedFor(page),
		})),
	));

describe('docs snippets', () => {
	test('the TypeScript fences of every docs page compile', () => {
		const failures = failuresOfSite()
			.filter((failure) => !isAllowed(failure.page, failure.heading))
			.map(
				(failure) =>
					`${failure.page}, fence ${failure.fence} under "${failure.heading}": ${failure.messages.join(' ')}`,
			);
		expect(failures).toEqual([]);
	});

	test('every allowed fence exists on a page and would otherwise fail', () => {
		for (const entry of ALLOWED_FENCES) {
			expect(entry.reason.trim(), `${entry.page} under "${entry.heading}" needs a reason`).not.toBe('');
			expect(docsPageIds(), `${entry.page} is not a docs page`).toContain(entry.page);
			const fences = parseCodeBlocks(readPage(entry.page)).filter(
				(block) => isTypeScriptFence(block) && block.heading === entry.heading,
			);
			expect(fences.length, `${entry.page} has no TypeScript fence under "${entry.heading}"`).toBeGreaterThan(0);
			const failures = failuresOfSite().filter(
				(failure) => failure.page === entry.page && failure.heading === entry.heading,
			);
			expect(
				failures.length,
				`${entry.page} under "${entry.heading}" compiles; drop it from the list`,
			).toBeGreaterThan(0);
		}
	});

	describe('the checker', () => {
		const fenceOf = (lang: string, code: string) => `\`\`\`${lang}\n${code}\n\`\`\``;
		const text = (...fences: string[]) => `# Page\n\n## Setup\n\n${fences.join('\n\n')}\n`;

		test('names the page and the fence of an identifier the snippet never imports', () => {
			const failures = checkPageSnippets(
				'demo/page',
				text(
					fenceOf('ts', 'export const a = 1;'),
					fenceOf('ts', 'export const registry = new PluginRegistry();'),
				),
				{},
			);
			expect(failures).toHaveLength(1);
			expect(failures[0]).toMatchObject({ page: 'demo/page', fence: 2, heading: 'Setup' });
			expect(failures[0]!.messages[0]).toContain("Cannot find name 'PluginRegistry'");
		});

		test('leaves a fence the caller skips, and fences that declare the same name do not collide', () => {
			const same = fenceOf('ts', 'const value = 1;');
			expect(checkPageSnippets('demo/page', text(same, same), {})).toEqual([]);
			const broken = fenceOf('ts', 'const n: number = "a";');
			expect(checkPageSnippets('demo/page', text(broken), {}, () => true)).toEqual([]);
			expect(checkPageSnippets('demo/page', text(broken), {})).toHaveLength(1);
		});

		test('reports pages that share a fence file name and an app file name separately', () => {
			const snippet = fenceOf('ts', "import { x } from './app';\nexport const n: number = x;");
			const failures = checkSiteSnippets([
				{ page: 'demo/first', text: text(snippet), app: { 'app.ts': "export const x = 'a';" } },
				{ page: 'demo/second', text: text(snippet), app: { 'app.ts': 'export const x = 1;' } },
				{ page: 'demo/third', text: text(snippet), app: { 'app.ts': "export const x = 'b';" } },
			]);
			expect(failures.map(({ page, fence }) => ({ page, fence }))).toEqual([
				{ page: 'demo/first', fence: 1 },
				{ page: 'demo/third', fence: 1 },
			]);
		});

		describe.each([
			{
				kind: 'a global declaration',
				declaring: 'export {};\ndeclare global {\n\tconst docsOnlyToken: string;\n}',
				using: 'export const token: string = docsOnlyToken;',
				own: 'export const own: string = docsOnlyToken;',
			},
			{
				kind: 'a Window augmentation',
				declaring: 'export {};\ndeclare global {\n\tinterface Window {\n\t\tdocsOnly: string;\n\t}\n}',
				using: 'export const value: string = window.docsOnly;',
				own: 'export const own: string = window.docsOnly;',
			},
			{
				kind: 'a module augmentation',
				declaring:
					"declare module 'react' {\n\tinterface CSSProperties {\n\t\tdocsOnly?: string;\n\t}\n}\nexport {};",
				using: "import type { CSSProperties } from 'react';\nexport const style: CSSProperties = { docsOnly: 'a' };",
				own: "import type { CSSProperties } from 'react';\nexport const own: CSSProperties = { docsOnly: 'a' };",
			},
			{
				kind: 'a triple-slash library reference',
				declaring: '/// <reference lib="es2023.array" />\nexport {};',
				using: 'export const sorted = [2, 1].toSorted();',
				own: '/// <reference lib="es2023.array" />\nexport const own = [2, 1].toSorted();',
			},
		])('a page with $kind', ({ declaring, using, own }) => {
			test('does not reach the other pages of the program', () => {
				const failures = checkSiteSnippets([
					{ page: 'demo/declares', text: text(fenceOf('ts', declaring)), app: {} },
					{ page: 'demo/uses', text: text(fenceOf('ts', using)), app: {} },
				]);
				expect(failures.map(({ page }) => page)).toEqual(['demo/uses']);
			});

			test('is not hidden by, and does not hide, a page that declares the same name', () => {
				const failures = checkSiteSnippets([
					{ page: 'demo/declares', text: text(fenceOf('ts', declaring)), app: {} },
					{ page: 'demo/uses', text: text(fenceOf('ts', using)), app: {} },
					{ page: 'demo/declares-too', text: text(fenceOf('ts', declaring)), app: {} },
				]);
				expect(failures.map(({ page }) => page)).toEqual(['demo/uses']);
			});

			test('still checks its own fences against the declaration', () => {
				const failures = checkSiteSnippets([
					{
						page: 'demo/declares',
						text: text(
							fenceOf('ts', declaring),
							fenceOf('ts', own),
							fenceOf('ts', 'export const n: number = "a";'),
						),
						app: {},
					},
				]);
				expect(failures.map(({ fence }) => fence)).toEqual([3]);
			});
		});

		test('resolves an installed module only for the pages that list it', () => {
			const snippet = fenceOf(
				'ts',
				`import { InputElementRegistration } from '${INSTALLED_BARREL}';\nexport const registration = InputElementRegistration;`,
			);
			const failures = checkSiteSnippets([
				{
					page: 'demo/installs',
					text: text(snippet),
					app: {},
					installed: { [INSTALLED_BARREL]: 'src/lib/installed-components/registrations.ts' },
				},
				{ page: 'demo/does-not', text: text(snippet), app: {} },
			]);
			expect(failures.map(({ page }) => page)).toEqual(['demo/does-not']);
		});

		test('resolves the files of the app and the titled fences of the page', () => {
			const titled = '```ts title="theme.ts"\nexport const theme = 1;\n```';
			const user = fenceOf(
				'ts',
				"import { theme } from './theme';\nimport { x } from './app';\nexport const y = theme + x;",
			);
			expect(checkPageSnippets('demo/page', text(titled, user), { 'app.ts': 'export const x = 2;' })).toEqual([]);
		});

		test('takes a title ending in .react.tsx as React JSX, which has no class attribute, and any other titled tsx file as Ecopages JSX', () => {
			const code = 'export const view = <p class="a" />;';
			const titled = (name: string) => `\`\`\`tsx title="${name}"\n${code}\n\`\`\``;
			expect(checkPageSnippets('demo/page', text(titled('view.tsx')), {})).toEqual([]);
			expect(checkPageSnippets('demo/page', text(titled('view.react.tsx')), {})).toHaveLength(1);
		});

		test('fails JSX under a ts tag and accepts it under tsx', () => {
			const code = 'export const view = <div />;';
			expect(checkPageSnippets('demo/page', text(fenceOf('ts', code)), {})).toHaveLength(1);
			expect(checkPageSnippets('demo/page', text(fenceOf('tsx', code)), {})).toEqual([]);
		});
	});
});
