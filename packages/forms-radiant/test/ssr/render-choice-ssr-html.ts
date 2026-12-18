import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { orphanSsrConfig, createOrphanEngine } from './orphan-engine';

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

/** The orphan fixture as a server renders it. */
export function renderOrphanSsrHtml(): string {
	const engine = createOrphanEngine();
	const config = engine.validateForm(orphanSsrConfig);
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

const describedOptions = [
	{ value: 'email', label: 'Email', description: 'One message a week' },
	{ value: 'sms', label: 'SMS' },
];

/** A form with one field of each choice element, each with an option that has a description and one that has none. */
export const choiceDescriptionSsrConfig = {
	id: 'choice-description-ssr',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: ['select', 'combobox', 'radio', 'checkbox-group'].map(($type) => ({
				$type,
				id: $type,
				name: $type,
				label: $type,
				options: describedOptions,
				defaultValue: $type === 'checkbox-group' ? ['email'] : 'email',
			})),
		},
	],
};

/** The description fixture as a server renders it. */
export function renderChoiceDescriptionSsrHtml(): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(choiceDescriptionSsrConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}
