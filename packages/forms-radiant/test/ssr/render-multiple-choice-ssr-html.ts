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

/**
 * A form with a multiple select and a multiple combobox, each with two options chosen in the reverse of the order
 * the options list them, so a test can tell value order from option order.
 */
const multipleChoiceSsrConfig = (disabled: boolean) => ({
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
				defaultValue: ['support', 'news'],
				disabled,
			})),
		},
	],
});

/** The multiple choice fixture as a server renders it. */
export function renderMultipleChoiceSsrHtml({ disabled = false } = {}): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(multipleChoiceSsrConfig(disabled));
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}
