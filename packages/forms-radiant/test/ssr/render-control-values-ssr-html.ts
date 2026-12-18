import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

const options = [
	{ value: 'a', label: 'Apples' },
	{ value: 'b', label: 'Bananas' },
];

/** A form with one field of each element whose control a field reads through its Radiant UI entry, each with a default. */
export const controlValuesSsrConfig = {
	id: 'control-values-ssr',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'input', name: 'input', label: 'Input', defaultValue: 'Ada' },
				{ $type: 'textarea', id: 'textarea', name: 'textarea', label: 'Textarea', defaultValue: 'Note' },
				{ $type: 'number', id: 'number', name: 'number', label: 'Number', defaultValue: 3 },
				{
					$type: 'slider',
					id: 'slider',
					name: 'slider',
					label: 'Slider',
					min: 0,
					max: 10,
					step: 1,
					defaultValue: 4,
				},
				{ $type: 'checkbox', id: 'checkbox', name: 'checkbox', label: 'Checkbox', defaultValue: true },
				{ $type: 'switch', id: 'switch', name: 'switch', label: 'Switch', defaultValue: true },
				{ $type: 'checkbox-group', id: 'group', name: 'group', label: 'Group', options, defaultValue: ['a'] },
				{ $type: 'radio', id: 'radio', name: 'radio', label: 'Radio', options, defaultValue: 'a' },
				{ $type: 'select', id: 'select', name: 'select', label: 'Select', options, defaultValue: 'a' },
				{ $type: 'combobox', id: 'combobox', name: 'combobox', label: 'Combobox', options, defaultValue: 'a' },
			],
		},
	],
};

/** The control values fixture as a server renders it. */
export function renderControlValuesSsrHtml(): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(controlValuesSsrConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}
