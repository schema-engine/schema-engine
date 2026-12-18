import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

const options = [
	{ value: 'news', label: 'News' },
	{ value: 'sales', label: 'Sales' },
	{ value: 'support', label: 'Support' },
];

/** A form with one field of each choice host the server renders, each with a default that is not its first option. */
export const choiceSsrConfig = {
	id: 'choice-ssr',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'select', id: 'topic', name: 'topic', label: 'Topic', options, defaultValue: 'sales' },
				{ $type: 'combobox', id: 'team', name: 'team', label: 'Team', options, defaultValue: 'support' },
				{ $type: 'radio', id: 'channel', name: 'channel', label: 'Channel', options, defaultValue: 'sales' },
			],
		},
	],
};

/** The choice fixture as a server renders it: through Radiant's render bridge, in hydrate mode. */
export function renderChoiceSsrHtml(): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(choiceSsrConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}

/** A form with one slider, which the server prints with a Radiant UI slider inside its host. */
export const sliderSsrConfig = {
	id: 'slider-ssr',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'slider',
					id: 'volume',
					name: 'volume',
					label: 'Volume',
					min: 0,
					max: 10,
					step: 1,
					defaultValue: 4,
				},
				{ $type: 'submit', label: 'Send' },
			],
		},
	],
};

/** The slider fixture as a server renders it, with the eager registrations. */
export function renderSliderSsrHtml(): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(sliderSsrConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}
