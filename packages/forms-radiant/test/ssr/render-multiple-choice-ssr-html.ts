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

/** A form with a multiple select and a multiple combobox, each with two options chosen. */
export const multipleChoiceSsrConfig = {
	id: 'multiple-choice-ssr',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: ['select', 'combobox'].map(($type) => ({
				$type,
				id: $type,
				name: $type,
				label: $type,
				multiple: true,
				options,
				defaultValue: ['news', 'support'],
			})),
		},
	],
};

/** The multiple choice fixture as a server renders it. */
export function renderMultipleChoiceSsrHtml(): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(multipleChoiceSsrConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}
