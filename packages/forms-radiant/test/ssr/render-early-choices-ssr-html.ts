import { jsx } from '@ecopages/jsx';
import { renderToString } from '@ecopages/jsx/server';
import { RuiCheckbox } from '@ecopages/radiant-ui/checkbox';
import { RuiCheckboxGroup } from '@ecopages/radiant-ui/checkbox-group';
import { RuiInput } from '@ecopages/radiant-ui/input';
import { RuiRadioGroup } from '@ecopages/radiant-ui/radio-group';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormField } from '@/elements/form-field';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

const options = [
	{ value: 'a', label: 'Apples' },
	{ value: 'b', label: 'Bananas' },
];

const elements = [
	{ $type: 'checkbox', name: 'unchecked', defaultValue: false },
	{ $type: 'checkbox', name: 'checkbox', defaultValue: true },
	{ $type: 'switch', name: 'switch', defaultValue: true },
	{ $type: 'checkbox-group', name: 'group', options, defaultValue: ['a'] },
	{ $type: 'radio', name: 'radio', options, defaultValue: 'a' },
	{ $type: 'radio', name: 'unpicked', options },
	{ $type: 'combobox', name: 'combobox', options, defaultValue: 'a' },
	{ $type: 'drop-zone', name: 'files' },
	{
		$type: 'checkbox-group',
		name: 'odd',
		options: [...options, { value: 1, label: 'One' }],
		defaultValue: [1],
	},
	{ $type: 'radio', name: 'off', options, defaultValue: 'b', disabled: true },
];

/** Fields of the application's own, around Radiant UI controls that no host of the form wraps. */
const ownFields = (readOnly: boolean) => [
	jsx(FormField, { readOnly, children: jsx(RuiRadioGroup, { name: 'own-radio', options, value: 'a' }) }),
	jsx(FormField, { readOnly, children: jsx(RuiCheckboxGroup, { name: 'own-group', options, value: ['a'] }) }),
	jsx(FormField, { readOnly, children: jsx(RuiCheckbox, { name: 'own-checkbox', checked: true }) }),
	jsx(FormField, { readOnly, defaultValue: 'ada', children: jsx(RuiInput, { name: 'own-text' }) }),
];

/** A form whose every control a browser lets a visitor change before the scripts load, editable or each read-only. */
export function renderEarlyChoicesSsrHtml(readOnly: boolean): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm({
		id: 'early-choices-ssr',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: elements.map((element) => ({
					...element,
					id: element.name,
					label: element.name,
					readOnly,
				})),
			},
		],
	});
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(
			FormRenderer({
				config,
				engine,
				defaultValues: { 'own-radio': 'a', 'own-group': ['a'], 'own-checkbox': true },
				children: ownFields(readOnly),
			}),
			{ mode: 'hydrate' },
		),
	);
}
