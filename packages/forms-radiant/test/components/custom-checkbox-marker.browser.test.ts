import { createFormEngine } from '@schema-engine/forms';
import { expect, onTestFinished, test } from 'vitest';
import { createRoot } from '@ecopages/jsx/client';
import { jsx, jsxs } from '@ecopages/jsx/jsx-runtime';
import { RuiCheckbox } from '@ecopages/radiant-ui/checkbox';
import { CheckboxElementContract, type CheckboxFieldConfig } from '@schema-engine/forms/default-elements';
import { FormController, FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { FieldGroup, RequiredMarker, fieldRequired } from '@schema-engine/forms-radiant/primitives';
import { containerOf, fieldOf } from './mount-field';

/** A checkbox an app writes itself: the contract of the built-in one, its own label, and the marker from `/primitives`. */
function CustomCheckbox(config: CheckboxFieldConfig) {
	return jsx(FieldGroup, {
		config,
		labelPlacement: 'none',
		children: jsx(RuiCheckbox, {
			id: config.id,
			name: config.name,
			children: jsxs('span', {
				'data-custom-label': '',
				children: [config.label, jsx(RequiredMarker, { required: fieldRequired(config) })],
			}),
		}),
	});
}

const builtInEngine = createFormEngine({ elements: schemaFormRegistrations });
const customEngine = createFormEngine({
	elements: [
		...schemaFormRegistrations.filter((registration) => registration.$type !== 'checkbox'),
		{ ...CheckboxElementContract, render: CustomCheckbox },
	],
});

const elements = [
	{ $type: 'input', id: 'mode', name: 'mode' },
	{
		$type: 'checkbox',
		id: 'terms',
		name: 'terms',
		label: 'Terms',
		constraints: [{ field: 'mode', operator: 'equals', value: 'need', $type: 'require' }],
	},
	{ $type: 'checkbox', id: 'news', name: 'news', label: 'News', rules: [{ $type: 'required' }] },
];

async function mount(engine: typeof builtInEngine) {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	const config = engine.validateForm({ id: 'marker', steps: [{ id: 'main', title: 'Main', elements }] });
	root.render(FormRenderer({ config, engine }));
	const form = host.querySelector<HTMLElement>('rui-form')!;
	await expect.poll(() => new FormController(form).container).toBeTruthy();
	const markerHidden = (name: string) =>
		fieldOf(host, name).querySelector('[data-se-required-marker]')!.hasAttribute('hidden');
	return { host, form, markerHidden };
}

test('a custom checkbox built from /primitives shows and hides its marker as the built-in checkbox does', async () => {
	const builtIn = await mount(builtInEngine);
	const custom = await mount(customEngine);
	expect(custom.host.querySelector('[data-custom-label]')).not.toBeNull();
	const states = () => ({
		builtIn: [builtIn.markerHidden('terms'), builtIn.markerHidden('news')],
		custom: [custom.markerHidden('terms'), custom.markerHidden('news')],
	});

	expect(states()).toEqual({ builtIn: [true, false], custom: [true, false] });

	containerOf(builtIn.form).setValue('mode', 'need');
	containerOf(custom.form).setValue('mode', 'need');
	await expect.poll(states).toEqual({ builtIn: [false, false], custom: [false, false] });

	containerOf(builtIn.form).setValue('mode', '');
	containerOf(custom.form).setValue('mode', '');
	await expect.poll(states).toEqual({ builtIn: [true, false], custom: [true, false] });
});
