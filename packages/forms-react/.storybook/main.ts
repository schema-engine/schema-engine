import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import type { StorybookConfig } from '@storybook/react-vite';
import { join, dirname, resolve } from 'path';
import tailwindcss from '@tailwindcss/vite';
import { tailwindReferencePlugin } from './tailwind-reference-plugin.ts';
import { mergeConfig } from 'vite';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const require = createRequire(import.meta.url);

/**
 * This function is used to resolve the absolute path of a package.
 * It is needed in projects that use Yarn PnP or are set up within a monorepo.
 */
function getAbsolutePath(value: string): any {
	return dirname(require.resolve(join(value, 'package.json')));
}

const config: StorybookConfig = {
	stories: [
		'../src/stories/**/*.mdx',
		{
			directory: '../src/stories',
			files: '**/*.stories.@(js|jsx|mjs|ts|tsx)',
		},
	],
	addons: [
		getAbsolutePath('@storybook/addon-a11y'),
		getAbsolutePath('@storybook/addon-docs'),
		getAbsolutePath('@storybook/addon-vitest'),
		'msw-storybook-addon',
	],
	framework: {
		name: getAbsolutePath('@storybook/react-vite'),
		options: {},
	},
	staticDirs: ['../public'],
	async viteFinal(config) {
		return mergeConfig(config, {
			resolve: {
				dedupe: ['react', 'react-dom'],
				alias: [
					{ find: '@/lib/utils', replacement: resolve(__dirname, '../../../registry/ui-stubs/lib/utils.ts') },
					{
						find: '@/components/ui/schema-engine/components/combobox',
						replacement: resolve(__dirname, '../../../registry/base-ui/primitives/combobox.tsx'),
					},
					{
						find: '@/components/ui/schema-engine/components/number-field',
						replacement: resolve(__dirname, '../../../registry/base-ui/primitives/number-field.tsx'),
					},
					{
						find: '@/components/ui/schema-engine/components/multiple-select',
						replacement: resolve(__dirname, '../../../registry/base-ui/primitives/multiple-select.tsx'),
					},
					{
						find: '@/components/ui/calendar',
						replacement: resolve(__dirname, '../../../registry/shared/primitives/calendar.tsx'),
					},
					{
						find: '@/components/ui/schema-engine/components',
						replacement: resolve(__dirname, '../../../registry/shared/primitives'),
					},
					{
						find: '@/components/schema-engine/forms',
						replacement: resolve(__dirname, '../../../registry/shared/forms'),
					},
					{
						find: '@/components/ui',
						replacement: resolve(__dirname, './ui'),
					},
					{ find: '@schema-engine/forms-react', replacement: resolve(__dirname, '../src') },
					{ find: /^@schema-engine\/forms-react\/(.*)$/, replacement: `${resolve(__dirname, '../src')}/$1` },
					{ find: /^@\//, replacement: `${resolve(__dirname, '../src')}/` },
				],
			},
			plugins: [
				tailwindReferencePlugin({ globalCssPath: path.join(__dirname, '../src/styles/global.css') }),
				tailwindcss(),
			],
		});
	},
};
export default config;
