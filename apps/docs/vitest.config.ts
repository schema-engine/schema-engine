import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

const dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * The aliases of the docs app, which the example files rely on.
 *
 * @remarks
 * The Examples import `@/components/schema-engine/forms/registrations`, the barrel that installing the shadcn registry
 * leaves in an app. The docs resolve it to `src/lib/installed-components/registrations.ts`, the same file as the
 * `paths` of `tsconfig.json`. The exact specifier comes first so the `@` prefix does not claim it.
 */
const alias = {
	'@/components/schema-engine/forms/registrations': path.resolve(
		dirname,
		'src/lib/installed-components/registrations.ts',
	),
	'@': path.resolve(dirname, 'src'),
};

/**
 * Dependencies the browser project pre-bundles before any test runs.
 *
 * @remarks
 * On a cold Vite cache, a dependency first reached while a test file loads is optimized mid-run, and Vite
 * reloads the page ("Vite unexpectedly reloaded a test"). The guide source and example tests render React and Radiant forms,
 * which reach these through the built packages, and the examples that load a zod locale import `zod/v4/locales` by name.
 */
const browserOptimizedDeps = [
	'@base-ui/react/number-field',
	'@ecopages/jsx/client',
	'@ecopages/radiant/context',
	'@ecopages/radiant/form-associated-element',
	'@ecopages/radiant/is-server',
	'@ecopages/signals',
	'@ecopages/radiant-ui/alert',
	'@ecopages/radiant-ui/autocomplete',
	'@ecopages/radiant-ui/badge',
	'@ecopages/radiant-ui/button',
	'@ecopages/radiant-ui/checkbox',
	'@ecopages/radiant-ui/checkbox-group',
	'@ecopages/radiant-ui/combobox',
	'@ecopages/radiant-ui/field',
	'@ecopages/radiant-ui/form',
	'@ecopages/radiant-ui/heading',
	'@ecopages/radiant-ui/helpers',
	'@ecopages/radiant-ui/input',
	'@ecopages/radiant-ui/label',
	'@ecopages/radiant-ui/listbox',
	'@ecopages/radiant-ui/number-field',
	'@ecopages/radiant-ui/radio-group',
	'@ecopages/radiant-ui/select',
	'@ecopages/radiant-ui/slider',
	'@ecopages/radiant-ui/switch',
	'@ecopages/radiant-ui/textarea',
	'libphonenumber-js',
	'lucide-react',
	'react',
	'react-dom/client',
	'zod/v4/locales',
];

export default defineConfig({
	root: dirname,
	resolve: { alias },
	test: {
		fileParallelism: false,
		projects: [
			{
				resolve: { alias },
				test: {
					name: 'unit',
					include: ['test/**/*.test.ts', 'scripts/**/*.test.ts', 'src/**/*.test.ts', 'src/**/*.test.tsx'],
					exclude: ['src/**/*.test.browser.ts'],
					environment: 'node',
					setupFiles: ['./test/unit-setup.ts'],
				},
			},
			{
				resolve: { alias },
				optimizeDeps: { include: browserOptimizedDeps },
				test: {
					name: 'browser',
					include: ['src/**/*.test.browser.ts'],
					browser: {
						enabled: true,
						headless: true,
						provider: playwright(),
						instances: [{ browser: 'chromium' }],
					},
				},
			},
			{
				test: {
					name: 'e2e',
					include: ['test/e2e/**/*.e2e.ts'],
					environment: 'node',
					globalSetup: ['./test/e2e/global-setup.ts'],
					hookTimeout: 180_000,
					testTimeout: 60_000,
				},
			},
		],
	},
});
