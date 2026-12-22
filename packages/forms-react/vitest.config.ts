import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserProjectLimits } from '../../scripts/vitest-browser-limits.ts';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const formsPackageRoot = path.resolve(dirname, '../forms/src');

/**
 * Where a primitive the Base UI port overrides is read from, as the registry's own catalog selects it.
 *
 * @remarks
 * `registry/shared/primitives` holds the shared implementations, and `registry/base-ui/primitives` the ones the
 * default (Base UI) port replaces, so a test that renders the registry's combobox, multiple select or number field resolves them
 * from there, as the Storybook project does.
 */
const baseUiPrimitives = ['combobox', 'multiple-select', 'number-field'].map((name) => ({
	find: `@/components/ui/schema-engine/components/${name}`,
	replacement: path.resolve(dirname, `../../registry/base-ui/primitives/${name}.tsx`),
}));

/**
 * Resolves what the React Aria port overrides to its own file when a React Aria file imports it, as the registry's
 * catalog selects it for that port.
 *
 * @remarks
 * The aliases above resolve every import to the Base UI port. `vi.mock` cannot stand in for an override, because a
 * browser-mode mock keeps the export names of the module it replaces, and the React Aria combobox exports more. The
 * date, phone and drop zone primitives, the array and wizard overlays and the shadcn components copied into `registry/aria/ui-stubs` resolve their `@/components/ui`
 * imports to those copies, so a popup renders on React Aria's own `popover`, `button` and `calendar`; the other aria
 * files keep the shared stubs and the mocks of their tests.
 */
const ariaOverlayPrimitives: Plugin = {
	name: 'aria-overlay-primitives',
	enforce: 'pre',
	resolveId(id, importer) {
		if (!importer?.includes('/registry/aria/')) return null;
		const ownPrimitive = /[\\/]primitives[\\/](combobox|date-picker)(?:\.tsx)?$/.exec(id);
		if (ownPrimitive) return path.resolve(dirname, `../../registry/aria/primitives/${ownPrimitive[1]}.tsx`);
		const ui = /[\\/](?:registry[\\/]ui-stubs|\.storybook[\\/]ui)[\\/]([a-z-]+)(?:\.tsx)?$/.exec(id);
		if (
			ui &&
			/\/registry\/aria\/(ui-stubs\/|primitives\/(date-picker|date-range-picker|phone-input|drop-zone)\.|overlays\/forms\/(inputs\/form-array-elements|recipes\/))/.test(
				importer,
			)
		) {
			return path.resolve(dirname, `../../registry/aria/ui-stubs/${ui[1]}.tsx`);
		}
		return null;
	},
};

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
		find: '@/components/ui/calendar',
		replacement: path.resolve(dirname, '.storybook/ui/calendar.tsx'),
	},
	{
		find: '@/components/ui',
		replacement: path.resolve(dirname, '../../registry/ui-stubs'),
	},
	{ find: '@/lib/utils', replacement: path.resolve(dirname, '../../registry/ui-stubs/lib/utils.ts') },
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
	'react',
	'react-day-picker',
	'react-dom',
	'react-dom/client',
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
			{
				plugins: [react(), tailwindcss(), ariaOverlayPrimitives],
				resolve: { alias },
				cacheDir: path.join(dirname, 'node_modules/.vite-browser'),
				optimizeDeps: { include: optimizedDeps },
				test: {
					name: 'browser',
					...browserProjectLimits(1),
					include: [
						'test/**/*.test.tsx',
						'test/**/*.browser.test.tsx',
						'test/form-state/action-context.test.ts',
						'src/stories/**/*.test.{ts,tsx}',
						'**/*.test-browser.{ts,tsx}',
					],
					setupFiles: ['./vitest.setup.ts'],
					browser: {
						enabled: true,
						headless: true,
						provider: playwright({
							contextOptions: { permissions: ['clipboard-read', 'clipboard-write'] },
						}),
						instances: [{ browser: 'chromium' }],
					},
				},
			},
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
