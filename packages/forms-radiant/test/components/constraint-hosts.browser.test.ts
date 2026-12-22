import { expect, onTestFinished, test } from 'vitest';
import { findFieldControl } from '@ecopages/radiant-ui/form';
import { jsx, type JsxRenderable } from '@ecopages/jsx/jsx-runtime';
import * as z from 'zod/mini';
import { defineInput, type ConstraintLogic, createFormEngine } from '@schema-engine/forms';
import type { ElementHost } from '@/components/internals/element-host';
import { createRoot } from '@ecopages/jsx/client';
import { FormController } from '@/adapters/radiant/controller';
import { containerOf, fieldOf, hasFieldOf, isFieldDisabled } from './mount-field';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormField } from '@/elements/form-field';
import type { SeMaskedInput } from '@/elements/inputs/form-masked-input';
import { schemaFormRegistrations } from '@/registrations';
import { anyValue } from '../lib/any-value';
import { FieldSetRegistration } from '@/elements/inputs/form-fieldset.registration';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';

const engine = createFormEngine({ elements: schemaFormRegistrations });

test('authored disabled survives live constraints', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	const config = engine.validateForm({
		id: 'disabled-form',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'mode', name: 'mode' },
					{
						$type: 'input',
						id: 'ref',
						name: 'ref',
						disabled: true,
						constraints: [
							{ field: 'mode', operator: 'equals', value: 'manual', $type: 'enable' },
							{ field: 'mode', operator: 'equals', value: 'manual', $type: 'hide' },
						],
					},
				],
			},
		],
	});
	root.render(FormRenderer({ config, engine }));
	const form = new FormController(host.querySelector('rui-form')!);
	try {
		await expect.poll(() => form.container).toBeTruthy();
		const field = fieldOf(host, 'ref');
		containerOf(form.host).setValue('mode', 'manual');
		await expect.poll(() => host.querySelector('se-element')?.hasAttribute('hidden')).toBe(true);
		expect(isFieldDisabled(field)).toBe(true);
	} finally {
		root.unmount();
		host.remove();
	}
});

async function mountFieldSet(fieldSet: Record<string, unknown>) {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	const config = engine.validateForm({
		id: 'fieldset-form',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'mode', name: 'mode' },
					{
						$type: 'fieldSet',
						id: 'address',
						name: 'address',
						elements: [
							{ $type: 'input', id: 'street', name: 'street', disabled: true },
							{ $type: 'input', id: 'city', name: 'city' },
						],
						...fieldSet,
					},
				],
			},
		],
	});
	root.render(FormRenderer({ config, engine }));
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	const field = (name: string) => fieldOf(host, `address.${name}`);
	return {
		form,
		field,
		wrapper: host.querySelector<HTMLElement>('[data-se-element-path="address"]')!,
	};
}

test('a child keeps its own disabled state after live constraints', async () => {
	const { form, field, wrapper } = await mountFieldSet({
		constraints: [{ field: 'mode', operator: 'equals', value: 'hide', $type: 'hide' }],
	});
	containerOf(form.host).setValue('mode', 'hide');
	await expect.poll(() => wrapper.hidden).toBe(true);
	expect(isFieldDisabled(field('street'))).toBe(true);
	expect(isFieldDisabled(field('city'))).toBe(false);
});

test('a constraint disable on a fieldset reaches every child it owns', async () => {
	const { form, field } = await mountFieldSet({
		constraints: [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }],
	});
	containerOf(form.host).setValue('mode', 'lock');
	await expect.poll(() => isFieldDisabled(field('city'))).toBe(true);
	containerOf(form.host).setValue('mode', 'open');
	await expect.poll(() => isFieldDisabled(field('city'))).toBe(false);
	expect(isFieldDisabled(field('street'))).toBe(true);
});

test('a constrained child inside a constrained fieldset keeps the fieldset disable', async () => {
	const { form, field } = await mountFieldSet({
		constraints: [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }],
		elements: [
			{
				$type: 'input',
				id: 'city',
				name: 'city',
				constraints: [{ field: '$.mode', operator: 'equals', value: 'never', $type: 'hide' }],
			},
		],
	});
	containerOf(form.host).setValue('mode', 'lock');
	await expect.poll(() => isFieldDisabled(field('city'))).toBe(true);
});

test('a fieldset require reaches its children and releases them', async () => {
	const { form, field } = await mountFieldSet({
		constraints: [{ field: 'mode', operator: 'equals', value: 'need', $type: 'require' }],
	});
	containerOf(form.host).setValue('mode', 'need');
	await expect.poll(() => field('city').required).toBe(true);
	containerOf(form.host).setValue('mode', 'open');
	await expect.poll(() => field('city').required).toBeFalsy();
});

test('a child keeps its own required marker after live constraints', async () => {
	const { form, field, wrapper } = await mountFieldSet({
		constraints: [{ field: 'mode', operator: 'equals', value: 'hide', $type: 'hide' }],
		elements: [{ $type: 'input', id: 'city', name: 'city', label: 'City', rules: [{ $type: 'required' }] }],
	});
	containerOf(form.host).setValue('mode', 'hide');
	await expect.poll(() => wrapper.hidden).toBe(true);
	expect(field('city').querySelector('[data-se-required-marker]')?.hasAttribute('hidden')).toBe(false);
	expect(field('city').required).toBeTruthy();
});

test('a row field of an authored disabled array stays disabled after live constraints, as it renders', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	const config = engine.validateForm({
		id: 'disabled-array',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{
						$type: 'arrayElements',
						id: 'contacts',
						name: 'contacts',
						disabled: true,
						elements: [
							{
								$type: 'input',
								id: 'email',
								name: 'email',
								constraints: [{ field: 'phone', operator: 'equals', value: 'hide', $type: 'hide' }],
							},
							{ $type: 'input', id: 'phone', name: 'phone' },
						],
					},
				],
			},
		],
	});
	root.render(FormRenderer({ config, engine, defaultValues: { contacts: [{ email: '', phone: '' }] } }));
	const form = new FormController(host.querySelector('rui-form')!);
	try {
		await expect.poll(() => form.container).toBeTruthy();
		const email = () => fieldOf(host, 'contacts.0.email');
		await expect.poll(() => hasFieldOf(host, 'contacts.0.email')).toBe(true);

		containerOf(form.host).setValue('contacts.0.phone', 'hide');

		await expect.poll(() => email()!.closest<HTMLElement>('[data-se-element-path]')!.hidden).toBe(true);
		expect(isFieldDisabled(email()!)).toBe(true);
	} finally {
		root.unmount();
		host.remove();
	}
});

const wrapperSources = ['Array', 'Box', 'City'] as const;

const trigger = (source: string, kind: 'lock' | 'need') => ({
	field: `ctl.${kind}${source}`,
	operator: 'equals',
	value: 'x',
	$type: kind === 'lock' ? 'disable' : 'require',
});

const constraintsFor = (source: string) => [trigger(source, 'lock'), trigger(source, 'need')];

async function mountNestedWrappers() {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	const config = engine.validateForm({
		id: 'nested-wrappers',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{
						$type: 'fieldSet',
						id: 'ctl',
						name: 'ctl',
						elements: wrapperSources.flatMap((source) => [
							{ $type: 'input', id: `lock${source}`, name: `lock${source}` },
							{ $type: 'input', id: `need${source}`, name: `need${source}` },
						]),
					},
					{
						$type: 'arrayElements',
						id: 'rows',
						name: 'rows',
						constraints: constraintsFor('Array'),
						elements: [
							{ $type: 'input', id: 'label', name: 'label' },
							{
								$type: 'fieldSet',
								id: 'box',
								name: 'box',
								constraints: constraintsFor('Box'),
								elements: [
									{
										$type: 'input',
										id: 'city',
										name: 'city',
										label: 'City',
										constraints: constraintsFor('City'),
									},
								],
							},
						],
					},
				],
			},
		],
	});
	root.render(FormRenderer({ config, engine, defaultValues: { rows: [{ label: '', box: { city: '' } }] } }));
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await expect.poll(() => hasFieldOf(host, 'rows.0.box.city')).toBe(true);
	return {
		form,
		city: fieldOf(host, 'rows.0.box.city'),
	};
}

test.each(wrapperSources)('a field takes the disable of the %s wrapper around it and releases it', async (source) => {
	const { form, city } = await mountNestedWrappers();
	expect(isFieldDisabled(city)).toBe(false);
	containerOf(form.host).setValue(`ctl.lock${source}`, 'x');
	await expect.poll(() => isFieldDisabled(city)).toBe(true);
	containerOf(form.host).setValue(`ctl.lock${source}`, '');
	await expect.poll(() => isFieldDisabled(city)).toBe(false);
});

test.each(wrapperSources)('a field takes the require of the %s wrapper around it and releases it', async (source) => {
	const { form, city } = await mountNestedWrappers();
	const marker = () => city.querySelector('[data-se-required-marker]')!.hasAttribute('hidden');
	expect(marker()).toBe(true);
	containerOf(form.host).setValue(`ctl.need${source}`, 'x');
	await expect.poll(() => city.required).toBe(true);
	expect(marker()).toBe(false);
	containerOf(form.host).setValue(`ctl.need${source}`, '');
	await expect.poll(() => city.required).toBeFalsy();
	expect(marker()).toBe(true);
});

test('a field keeps the union of its wrappers while one of them releases', async () => {
	const { form, city } = await mountNestedWrappers();
	for (const source of wrapperSources) {
		containerOf(form.host).setValue(`ctl.lock${source}`, 'x');
		containerOf(form.host).setValue(`ctl.need${source}`, 'x');
	}
	await expect.poll(() => isFieldDisabled(city) && city.required === true).toBe(true);

	containerOf(form.host).setValue('ctl.lockArray', '');
	containerOf(form.host).setValue('ctl.needArray', '');
	containerOf(form.host).setValue('ctl.lockBox', '');
	containerOf(form.host).setValue('ctl.needBox', '');
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(isFieldDisabled(city)).toBe(true);
	expect(city.required).toBe(true);

	containerOf(form.host).setValue('ctl.lockCity', '');
	containerOf(form.host).setValue('ctl.needCity', '');
	await expect.poll(() => isFieldDisabled(city)).toBe(false);
	expect(city.required).toBeFalsy();
});

async function mountRequireOnDependent() {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	const config = engine.validateForm({
		id: 'require-revalidation',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'mode', name: 'mode' },
					{
						$type: 'input',
						id: 'code',
						name: 'code',
						constraints: [{ field: 'mode', operator: 'equals', value: 'need', $type: 'require' }],
					},
				],
			},
		],
	});
	root.render(FormRenderer({ config, engine }));
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	const code = fieldOf(host, 'code');
	return {
		form,
		code,
		host,
	};
}

test('a constraint that turns require on shows no error on a field nobody has reached', async () => {
	const { form, code } = await mountRequireOnDependent();
	containerOf(form.host).setValue('mode', 'need');
	await expect.poll(() => code.required).toBe(true);
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(containerOf(form.host).getSnapshot().errors.code).toBeUndefined();
});

test('a constraint that turns require on validates a field the user already touched', async () => {
	const { form, code } = await mountRequireOnDependent();
	form.container!.blur('code');
	containerOf(form.host).setValue('mode', 'need');
	await expect.poll(() => code.required).toBe(true);
	await expect.poll(() => containerOf(form.host).getSnapshot().errors.code).toBeTruthy();
});

test('turning require on and off changes only what the field announces', async () => {
	const { form, code } = await mountRequireOnDependent();
	expect(code.required).toBe(false);
	containerOf(form.host).setValue('mode', 'need');
	await expect.poll(() => code.required).toBe(true);
	containerOf(form.host).setValue('mode', '');
	await expect.poll(() => code.required).toBeFalsy();
});

async function mountForm(elements: Record<string, unknown>[], defaultValues?: Record<string, unknown>) {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	const config = engine.validateForm({ id: 'hosts', steps: [{ id: 'main', title: 'Main', elements }] });
	root.render(FormRenderer({ config, engine, defaultValues }));
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	return {
		form,
		host,
	};
}

const hideWhen = (field: string, value: string) => [{ field, operator: 'equals', value, $type: 'hide' }];

const rowForm = [
	{
		$type: 'arrayElements',
		id: 'rows',
		name: 'rows',
		elements: [
			{ $type: 'input', id: 'kind', name: 'kind' },
			{ $type: 'input', id: 'tag', name: 'tag', constraints: hideWhen('kind', 'hide') },
		],
	},
];

test('changing the fieldPath of a connected host resolves its siblings in the new row', async () => {
	const { host } = await mountForm(rowForm, { rows: [{ kind: 'hide' }, { kind: 'show' }] });
	const wrapper = () => host.querySelector<ElementHost>('[data-se-element-path="rows.0.tag"]')!;
	const first = wrapper();
	await expect.poll(() => first.hidden).toBe(true);

	first.fieldPath = 'rows.1.tag';

	await expect.poll(() => first.hidden).toBe(false);
});

test('a require released on a touched field clears its error', async () => {
	const { form, host } = await mountForm([
		{ $type: 'input', id: 'mode', name: 'mode' },
		{
			$type: 'input',
			id: 'code',
			name: 'code',
			constraints: [{ field: 'mode', operator: 'equals', value: 'need', $type: 'require' }],
		},
	]);
	const code = fieldOf(host, 'code');
	form.container!.blur('code');
	containerOf(form.host).setValue('mode', 'need');
	await expect.poll(() => containerOf(form.host).getSnapshot().errors.code).toBeTruthy();

	containerOf(form.host).setValue('mode', '');

	await expect.poll(() => code.required).toBeFalsy();
	await expect.poll(() => containerOf(form.host).getSnapshot().errors.code).toBeUndefined();
});

test('a require released after a failed check clears its error', async () => {
	const { form } = await mountForm([
		{ $type: 'input', id: 'mode', name: 'mode' },
		{
			$type: 'input',
			id: 'code',
			name: 'code',
			constraints: [{ field: 'mode', operator: 'equals', value: 'need', $type: 'require' }],
		},
	]);
	containerOf(form.host).setValue('mode', 'need');
	expect(await containerOf(form.host).validate()).toEqual({ outcome: 'invalid' });
	expect(containerOf(form.host).getSnapshot().errors.code).toBeTruthy();

	containerOf(form.host).setValue('mode', '');

	await expect.poll(() => containerOf(form.host).getSnapshot().errors.code).toBeUndefined();
});

test('array rows evaluate their constraints independently, including a row added later', async () => {
	const { form, host } = await mountForm(rowForm, { rows: [{ kind: 'hide' }, { kind: 'show' }] });
	const hidden = () => [...host.querySelectorAll<HTMLElement>('se-element')].map((wrapper) => wrapper.hidden);
	await expect.poll(hidden).toEqual([true, false]);

	containerOf(form.host).setValue('rows.0.kind', 'show');
	await expect.poll(hidden).toEqual([false, false]);

	containerOf(form.host).setValue('rows.1.kind', 'hide');
	await expect.poll(hidden).toEqual([false, true]);

	containerOf(form.host).fieldArray('rows').append({ kind: 'hide', tag: '' });
	await expect.poll(hidden).toEqual([false, true, true]);

	containerOf(form.host).setValue('rows.2.kind', 'show');
	await expect.poll(hidden).toEqual([false, true, false]);
});

const choices = [
	{ label: 'A', value: 'a' },
	{ label: 'B', value: 'b' },
];

const hostElements = [
	{ $type: 'select', id: 'select', name: 'select', options: choices },
	{ $type: 'combobox', id: 'combobox', name: 'combobox', options: choices },
	{ $type: 'radio', id: 'radio', name: 'radio', options: choices },
	{ $type: 'checkbox-group', id: 'checkboxGroup', name: 'checkboxGroup', options: choices },
	{ $type: 'slider', id: 'slider', name: 'slider' },
	{ $type: 'switch', id: 'switch', name: 'switch' },
	{ $type: 'checkbox', id: 'checkbox', name: 'checkbox' },
	{ $type: 'number', id: 'number', name: 'number' },
	{ $type: 'textarea', id: 'textarea', name: 'textarea' },
	{ $type: 'masked-input', id: 'masked', name: 'masked', mask: '00-00' },
	{ $type: 'input-otp', id: 'otp', name: 'otp' },
	{ $type: 'drop-zone', id: 'dropZone', name: 'dropZone' },
];

test('a disable constraint reaches the control of every element and releases it', async () => {
	const { form, host } = await mountForm([
		{ $type: 'input', id: 'mode', name: 'mode' },
		...hostElements.map((element) => ({
			...element,
			constraints: [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }],
		})),
	]);
	const disabledControls = () =>
		hostElements
			.filter(({ name }) => {
				const field = fieldOf(host, name);
				const parts = [...field.querySelectorAll<HTMLInputElement>('input, textarea, button')];
				return (
					Reflect.get(findFieldControl(field)!, 'disabled') === true && parts.every((part) => part.disabled)
				);
			})
			.map(({ name }) => name);
	await expect.poll(disabledControls).toEqual([]);
	containerOf(form.host).setValue('mode', 'lock');
	await expect.poll(disabledControls).toEqual(hostElements.map(({ name }) => name));
	containerOf(form.host).setValue('mode', 'open');
	await expect.poll(disabledControls).toEqual([]);
});

test('a control that connects after its field takes the disable the form holds for its path', async () => {
	const late = defineInput({
		value: anyValue,
		$type: 'late',
		schema: z.looseObject({
			$type: z.literal('late'),
			id: z.string(),
			name: z.string(),
			constraints: z.optional(z.custom<ConstraintLogic[]>()),
		}),
		metadata: { name: 'Late', category: 'input' },
		render: () => FormField({ children: null }),
	});
	const lateEngine = createFormEngine({ elements: [...schemaFormRegistrations, late] });
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	const config = lateEngine.validateForm({
		id: 'late-control',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'mode', name: 'mode' },
					{
						$type: 'late',
						id: 'late',
						name: 'late',
						constraints: [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }],
					},
				],
			},
		],
	});
	root.render(FormRenderer({ config, engine: lateEngine, defaultValues: { mode: 'lock' } }));
	const form = new FormController(host.querySelector('rui-form')!);
	try {
		await expect.poll(() => form.container).toBeTruthy();
		const column = host.querySelector('[data-se-element-path="late"] se-field [data-ref="field"]')!;
		const control = document.createElement('se-masked-input') as SeMaskedInput;
		control.setAttribute('name', 'late');
		column.append(control);

		await expect.poll(() => control.disabled).toBe(true);
	} finally {
		root.unmount();
		host.remove();
	}
});

const lockWhen = (field: string, value: string) => [{ field, operator: 'equals', value, $type: 'disable' }];

test('renaming the control of a mounted field applies the constraints of its new path', async () => {
	const { form, host } = await mountForm([
		{ $type: 'input', id: 'mode', name: 'mode' },
		{ $type: 'input', id: 'first', name: 'first', constraints: lockWhen('mode', 'lock') },
	]);
	const control = findFieldControl(fieldOf(host, 'first')) as HTMLInputElement;
	containerOf(form.host).setValue('mode', 'lock');
	await expect.poll(() => control.disabled).toBe(true);

	control.setAttribute('name', 'second');

	await expect.poll(() => control.disabled).toBe(false);

	control.setAttribute('name', 'first');

	await expect.poll(() => control.disabled).toBe(true);
});

test('a replacement control keeps its own authored disabled when the previous control was disabled by a constraint', async () => {
	const { form, host } = await mountForm([
		{ $type: 'input', id: 'mode', name: 'mode' },
		{ $type: 'input', id: 'first', name: 'first', constraints: lockWhen('mode', 'lock') },
	]);
	const field = fieldOf(host, 'first');
	const previous = findFieldControl(field) as HTMLInputElement;
	containerOf(form.host).setValue('mode', 'lock');
	await expect.poll(() => previous.disabled).toBe(true);

	const replacement = document.createElement('se-masked-input') as SeMaskedInput;
	replacement.setAttribute('name', 'other');
	replacement.setAttribute('disabled', '');
	previous.replaceWith(replacement);

	await new Promise((resolve) => setTimeout(resolve, 100));
	expect(replacement.disabled).toBe(true);
});

test('a replacement control that is already disabled stays disabled when the constraint on its path is released', async () => {
	const { form, host } = await mountForm([
		{ $type: 'input', id: 'mode', name: 'mode' },
		{ $type: 'input', id: 'first', name: 'first', constraints: lockWhen('mode', 'lock') },
	]);
	const field = fieldOf(host, 'first');
	const previous = findFieldControl(field) as HTMLInputElement;
	containerOf(form.host).setValue('mode', 'lock');
	await expect.poll(() => previous.disabled).toBe(true);

	const replacement = document.createElement('se-masked-input') as SeMaskedInput;
	replacement.setAttribute('name', 'first');
	replacement.setAttribute('disabled', '');
	previous.replaceWith(replacement);
	await expect.poll(() => findFieldControl(field)).toBe(replacement);

	containerOf(form.host).setValue('mode', 'open');
	await new Promise((resolve) => setTimeout(resolve, 100));
	expect(replacement.hasAttribute('disabled')).toBe(true);
});

test('a control that loses its name is released from the constraint the field applied to its old path', async () => {
	const { form, host } = await mountForm([
		{ $type: 'input', id: 'mode', name: 'mode' },
		{ $type: 'input', id: 'first', name: 'first', constraints: lockWhen('mode', 'lock') },
	]);
	const control = findFieldControl(fieldOf(host, 'first')) as HTMLInputElement;
	containerOf(form.host).setValue('mode', 'lock');
	await expect.poll(() => control.disabled).toBe(true);

	control.removeAttribute('name');

	await expect.poll(() => control.disabled).toBe(false);
});

test('a disable constraint active when the form renders is released with the constraint', async () => {
	const { form, host } = await mountForm(
		[
			{ $type: 'input', id: 'mode', name: 'mode' },
			{ $type: 'input', id: 'first', name: 'first', constraints: lockWhen('mode', 'lock') },
		],
		{ mode: 'lock' },
	);
	const control = findFieldControl(fieldOf(host, 'first')) as HTMLInputElement;
	expect(control.disabled).toBe(true);

	containerOf(form.host).setValue('mode', 'open');

	await expect.poll(() => control.disabled).toBe(false);
});

test('a control that loses its name is released from the requirement of its old path', async () => {
	const { form, host } = await mountForm([
		{ $type: 'input', id: 'mode', name: 'mode' },
		{
			$type: 'input',
			id: 'first',
			name: 'first',
			constraints: [{ field: 'mode', operator: 'equals', value: 'need', $type: 'require' }],
		},
	]);
	const field = fieldOf(host, 'first');
	const control = findFieldControl(field) as HTMLInputElement;
	containerOf(form.host).setValue('mode', 'need');
	await expect.poll(() => field.required).toBe(true);
	expect(field.querySelector('[data-se-required-marker]')!.hasAttribute('hidden')).toBe(false);

	control.removeAttribute('name');

	await expect.poll(() => field.required).toBeFalsy();
	expect(field.querySelector('[data-se-required-marker]')!.hasAttribute('hidden')).toBe(true);
	expect(control.getAttribute('aria-required')).not.toBe('true');
});

test('a server-hidden wrapper stays hidden through hydration until values say otherwise', async () => {
	const hiddenStates: { target: Node; hidden: boolean }[] = [];
	const observer = new MutationObserver((records) => {
		for (const { target } of records) {
			if (target.nodeName === 'SE-CONSTRAINT')
				hiddenStates.push({ target, hidden: (target as HTMLElement).hidden });
		}
	});
	observer.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['hidden'] });
	const { form, host } = await mountForm(
		[
			{ $type: 'input', id: 'mode', name: 'mode' },
			{ $type: 'input', id: 'ref', name: 'ref', constraints: hideWhen('mode', 'hide') },
		],
		{ mode: 'hide' },
	);
	try {
		const wrapper = host.querySelector<ElementHost>('se-element')!;
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(wrapper.hidden).toBe(true);
		expect(hiddenStates.filter(({ target }) => target === wrapper).map(({ hidden }) => hidden)).not.toContain(
			false,
		);

		containerOf(form.host).setValue('mode', 'show');
		await expect.poll(() => wrapper.hidden).toBe(false);
	} finally {
		observer.disconnect();
	}
});

test('a server-rendered hidden wrapper keeps its snapshot while no instance publishes values', async () => {
	const host = document.createElement('div');
	host.innerHTML = `<se-element hidden data-se-element-path="ref" data-se-constraints='${JSON.stringify(hideWhen('mode', 'hide'))}'></se-element>`;
	document.body.append(host);
	try {
		const wrapper = host.querySelector<ElementHost>('se-element')!;
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(wrapper.hidden).toBe(true);
	} finally {
		host.remove();
	}
});

test('an unnamed constrained element in an array row resolves its siblings in that row, before and after hydration', async () => {
	const note = defineInput({
		value: anyValue,
		$type: 'note',
		schema: z.looseObject({
			$type: z.literal('note'),
			id: z.string(),
			constraints: z.optional(z.custom<ConstraintLogic[]>()),
		}),
		metadata: { name: 'Note', category: 'input' },
		render: () => jsx('p', { children: 'note' }),
	});
	const noteEngine = createFormEngine({ elements: [...schemaFormRegistrations, note] });
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	const config = noteEngine.validateForm({
		id: 'unnamed',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{
						$type: 'arrayElements',
						id: 'rows',
						name: 'rows',
						elements: [
							{ $type: 'input', id: 'kind', name: 'kind' },
							{ $type: 'note', id: 'remark', constraints: hideWhen('kind', 'hide') },
						],
					},
				],
			},
		],
	});
	root.render(
		FormRenderer({ config, engine: noteEngine, defaultValues: { rows: [{ kind: 'hide' }, { kind: 'show' }] } }),
	);
	const hidden = () => [...host.querySelectorAll<HTMLElement>('se-element')].map((wrapper) => wrapper.hidden);
	const form = new FormController(host.querySelector('rui-form')!);
	try {
		await expect.poll(() => hidden().length).toBe(2);
		await expect.poll(() => form.container).toBeTruthy();
		expect(hidden()).toEqual([true, false]);
		expect(hidden()).toEqual([true, false]);
		containerOf(form.host).setValue('rows.1.kind', 'hide');
		await expect.poll(hidden).toEqual([true, true]);
		containerOf(form.host).setValue('rows.0.kind', 'show');
		await expect.poll(hidden).toEqual([false, true]);
	} finally {
		root.unmount();
		host.remove();
	}
});

test.each([
	['field', 'input', InputElementRegistration],
	['fieldset', 'fieldSet', FieldSetRegistration],
])(
	'a %s its own render disables stays disabled when the constraint active at first render releases',
	async (_case, $type, registration) => {
		const locking = createFormEngine({
			elements: schemaFormRegistrations.map((each) =>
				each === registration
					? ({
							...registration,
							render: (config: never) =>
								(registration.render as (locked: object) => JsxRenderable)({
									...(config as object),
									disabled: true,
									ownDisabled: true,
								}),
						} as typeof each)
					: each,
			),
		});
		const host = document.createElement('div');
		document.body.append(host);
		const root = createRoot(host);
		onTestFinished(() => {
			root.unmount();
			host.remove();
		});
		const lock = [{ $type: 'disable', field: 'mode', operator: 'equals', value: 'lock' }];
		const inner = [
			{ $type: 'input', id: 'city', name: 'city', label: 'City' },
			{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
		];
		const target =
			$type === 'input'
				? { $type, id: 'ref', name: 'ref', label: 'Ref', constraints: lock }
				: { $type, id: 'address', name: 'address', constraints: lock, elements: inner };
		const config = locking.validateForm({
			id: 'own-disabled',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [{ $type: 'textarea', id: 'mode', name: 'mode', label: 'Mode' }, target],
				},
			],
		});
		root.render(FormRenderer({ config, engine: locking, defaultValues: { mode: 'lock' } }));
		const form = new FormController(host.querySelector('rui-form')!);
		await expect.poll(() => form.container).toBeTruthy();
		const disabled = () =>
			$type === 'input'
				? [host.querySelector<HTMLInputElement>('input[name="ref"]')?.disabled]
				: [
						host.querySelector<HTMLInputElement>('input[name="address.city"]')?.disabled,
						host.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled,
					];
		const all = Array.from({ length: $type === 'input' ? 1 : 2 }, () => true);
		await expect.poll(disabled).toEqual(all);

		containerOf(form.host).setValue('mode', '');
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(disabled()).toEqual(all);
	},
);
