import type { Preview } from '@ecopages/storybook-radiant-vite';
import '@ecopages/radiant/client/install-hydrator';
import './preview.css';
import { applyDesignTokens, registerDesignTokenGlobalsSync } from './apply-design-tokens';

registerDesignTokenGlobalsSync();

const preview: Preview = {
	globalTypes: {
		ruiColors: {
			name: 'Colors',
			description: 'Brand palette',
			defaultValue: 'glacier',
			toolbar: {
				icon: 'paintbrush',
				items: [
					{ value: 'glacier', title: 'Glacier (default)' },
					{ value: 'aurora', title: 'Aurora' },
					{ value: 'basalt', title: 'Basalt' },
					{ value: 'ember', title: 'Ember' },
				],
				dynamicTitle: true,
			},
		},
		ruiSpacing: {
			name: 'Spacing',
			defaultValue: 'default',
			toolbar: {
				icon: 'component',
				items: [
					{ value: 'default', title: 'Default' },
					{ value: 'compact', title: 'Compact' },
					{ value: 'wide', title: 'Wide' },
				],
				dynamicTitle: true,
			},
		},
		ruiRadius: {
			name: 'Radius',
			defaultValue: 'default',
			toolbar: {
				icon: 'circlehollow',
				items: [
					{ value: 'default', title: 'Default' },
					{ value: 'soft', title: 'Soft' },
					{ value: 'sharp', title: 'Sharp' },
				],
				dynamicTitle: true,
			},
		},
		ruiColorMode: {
			name: 'Mode',
			defaultValue: 'light',
			toolbar: {
				icon: 'mirror',
				items: [
					{ value: 'light', title: 'Light' },
					{ value: 'dark', title: 'Dark' },
				],
				dynamicTitle: true,
			},
		},
	},
	decorators: [
		(Story, context) => {
			applyDesignTokens(context.globals as Record<string, string>);
			return Story();
		},
	],
	parameters: {
		layout: 'padded',
		controls: {
			matchers: {
				color: /(background|color)$/i,
				date: /Date$/i,
			},
		},
		a11y: {
			test: 'error',
		},
		radiant: {
			renderMode: 'client',
		},
	},
};

export default preview;
