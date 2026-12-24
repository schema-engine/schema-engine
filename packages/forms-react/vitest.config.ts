import { configDefaults, defineConfig, type TestProjectInlineConfiguration } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tailwindReferencePlugin } from './.storybook/tailwind-reference-plugin.ts';
import { browserProjectLimits } from '../../scripts/vitest-browser-limits.ts';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const formsPackageRoot = path.resolve(dirname, '../forms/src');

/**
 * Where a primitive the Base UI port overrides is read from, as the registry's own catalog selects it.
 *
 * @remarks
 * `registry/shared/primitives` holds the shared implementations, and `registry/base-ui/primitives` the ones the
 * default (Base UI) port replaces, so a test that renders the registry's combobox, multiple select, number field or slider resolves them
 * from there, as the Storybook project does.
 */
const baseUiPrimitives = ['combobox', 'multiple-select', 'number-field', 'slider'].map((name) => ({
	find: `@/components/ui/schema-engine/components/${name}`,
	replacement: path.resolve(dirname, `../../registry/base-ui/primitives/${name}.tsx`),
}));

const registryRoot = path.resolve(dirname, '../../registry');

/** The folders the aliases below resolve to, and the one of a port that holds its version of a file in them. */
const portFolders = [
	{ from: path.join(registryRoot, 'shared/forms'), own: 'overlays/forms' },
	{ from: path.join(registryRoot, 'shared/primitives'), own: 'primitives' },
	{ from: path.join(registryRoot, 'base-ui/primitives'), own: 'primitives' },
	{ from: path.resolve(dirname, '.storybook/ui'), own: 'ui' },
];

/**
 * Gives every file of a test the version an app of `port` installs, whichever file imports it.
 *
 * @remarks
 * The aliases below resolve to the Base UI port and to its shadcn components, the ones Storybook renders. This replaces
 * each file the port has its own version of, as the registry's catalog selects it, also where a shared file imports its
 * sibling by a relative path.
 */
function portResolution(port: 'aria' | 'radix'): Plugin {
	return {
		name: `registry-${port}-resolution`,
		enforce: 'pre',
		resolveId(id, importer) {
			const file = id.startsWith('.') && importer ? path.resolve(path.dirname(importer), id) : id;
			const folder = portFolders.find(({ from }) => file.startsWith(`${from}${path.sep}`));
			if (!folder) return null;
			const own = path.join(registryRoot, port, folder.own, path.relative(folder.from, file));
			return [own, `${own}.tsx`, `${own}.ts`].find((candidate) => existsSync(candidate)) ?? null;
		},
	};
}

const alias = [
	...baseUiPrimitives,
	{
		find: '@/components/ui/schema-engine/components',
		replacement: path.resolve(dirname, '../../registry/shared/primitives'),
	},
	{
		find: '@/components/schema-engine/forms',
		replacement: path.resolve(dirname, '../../registry/shared/forms'),
	},
	{
		find: /^@schema-engine\/forms\/lib\/logger$/,
		replacement: `${formsPackageRoot}/lib/logger.ts`,
	},
	{
		find: /^@schema-engine\/forms\/lib\/normalized-form-config$/,
		replacement: `${formsPackageRoot}/lib/normalized-form-config.ts`,
	},
	{
		find: '@/components/ui',
		replacement: path.resolve(dirname, '.storybook/ui'),
	},
	{ find: '@/lib/utils', replacement: path.resolve(dirname, '.storybook/lib/utils.ts') },
	{ find: '@', replacement: path.resolve(dirname, 'src') },
	{ find: /^@schema-engine\/forms-react$/, replacement: path.resolve(dirname, 'src/index.ts') },
	{
		find: /^@schema-engine\/forms-react\/(.*)$/,
		replacement: `${path.resolve(dirname, 'src')}/$1`,
	},
];

/**
 * Dependencies the browser and storybook projects pre-bundle before any test or story runs.
 *
 * @remarks
 * A dependency first reached by a test or a story is otherwise optimized mid-run, and Vite then reloads the page,
 * which fails whatever was loading ("Vite unexpectedly reloaded a test"). Listing what the registry controls import
 * keeps the first optimization complete. The browser project has its own `cacheDir`, so it keeps it warm for the next
 * run; the Storybook plugin sets the storybook project's (`node_modules/.cache/storybook/<id>/sb-vitest`).
 */
const optimizedDeps = [
	'@base-ui/react',
	'@base-ui/react/button',
	'@base-ui/react/checkbox',
	'@base-ui/react/dialog',
	'@base-ui/react/field',
	'@base-ui/react/input',
	'@base-ui/react/merge-props',
	'@base-ui/react/number-field',
	'@base-ui/react/popover',
	'@base-ui/react/radio',
	'@base-ui/react/radio-group',
	'@base-ui/react/scroll-area',
	'@base-ui/react/select',
	'@base-ui/react/separator',
	'@base-ui/react/slider',
	'@base-ui/react/switch',
	'@base-ui/react/use-render',
	'class-variance-authority',
	'clsx',
	'cmdk',
	'date-fns',
	'input-otp',
	'libphonenumber-js/min',
	'lucide-react',
	'radix-ui',
	'react',
	'react-day-picker',
	'react-dom',
	'react-dom/client',
	'react-dom/server',
	'react-dropzone',
	'react-phone-number-input',
	'react-phone-number-input/flags',
	'react-aria-components',
	'react/jsx-dev-runtime',
	'react/jsx-runtime',
	'storybook/test',
	'tailwind-merge',
	'valibot',
	'zod/mini',
];

/** A project of browser tests over the Base UI port, or over `port`. */
function browserProject({
	name,
	port,
	include = [
		'test/**/*.test.tsx',
		'test/**/*.browser.test.tsx',
		'test/form-state/action-context.test.ts',
		'src/stories/**/*.test.{ts,tsx}',
		'**/*.test-browser.{ts,tsx}',
	],
	exclude = [],
}: {
	name: string;
	port?: 'aria' | 'radix';
	include?: string[];
	exclude?: string[];
}): TestProjectInlineConfiguration {
	return {
		plugins: [
			react(),
			tailwindReferencePlugin({ globalCssPath: path.resolve(dirname, 'src/styles/global.css') }),
			tailwindcss(),
			...(port ? [portResolution(port)] : []),
		],
		resolve: { alias },
		cacheDir: path.join(dirname, `node_modules/.vite-${name}`),
		optimizeDeps: { include: optimizedDeps },
		test: {
			name,
			...browserProjectLimits(1),
			include,
			exclude: [...configDefaults.exclude, ...exclude],
			setupFiles: ['./vitest.setup.ts', './test/helpers/app-styles.ts'],
			browser: {
				enabled: true,
				headless: true,
				provider: playwright({
					contextOptions: { permissions: ['clipboard-read', 'clipboard-write'] },
				}),
				instances: [{ browser: 'chromium' }],
			},
		},
	};
}

export default defineConfig({
	resolve: { alias },
	test: {
		projects: [
			{
				plugins: [react()],
				resolve: { alias },
				test: {
					name: 'unit',
					environment: 'node',
					include: ['test/**/*.test.ts'],
					exclude: ['test/form-state/action-context.test.ts'],
				},
			},
			browserProject({ name: 'browser', exclude: ['test/registry/{aria,radix}-*'] }),
			browserProject({ name: 'browser-radix', port: 'radix', include: ['test/registry/radix-*.test.tsx'] }),
			browserProject({ name: 'browser-aria', port: 'aria', include: ['test/registry/aria-*.test.tsx'] }),
			{
				plugins: [react(), storybookTest({ configDir: path.join(dirname, '.storybook') })],
				resolve: { alias },
				optimizeDeps: { include: optimizedDeps },
				test: {
					name: 'storybook',
					...browserProjectLimits(2),
					setupFiles: ['./.storybook/vitest.setup.ts'],
					browser: {
						enabled: true,
						headless: true,
						provider: playwright(),
						instances: [{ browser: 'chromium' }],
						viewport: { width: 1280, height: 720 },
					},
				},
			},
		],
	},
});
