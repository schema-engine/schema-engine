import { afterEach, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createRoot } from '@ecopages/jsx/client';
import { StepIndicatorsConfigSchema } from '@schema-engine/forms/recipes/built-in';
import { FormRenderer } from '@/components/internals/form-renderer';
import { StepIndicatorsElement } from '@/components/blocks/step-indicators';
import type { SeFormArray } from '@/elements/inputs/form-array-elements';
import { FormController } from '@/adapters/radiant/controller';
import { containerOf } from './mount-field';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import type { FormMeta } from '@/lib/instance-view';
import { instanceAt } from '../adapters/test-instance';

afterEach(() => document.body.replaceChildren());

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

async function mountArray() {
	const host = document.createElement('div');
	document.body.append(host);
	const config = {
		id: 'rows',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{
						$type: 'arrayElements',
						name: 'contacts',
						label: 'Contacts',
						defaultValue: ['a', 'b', 'c'],
						elements: [{ $type: 'input', name: 'item', label: 'Item' }],
					},
				],
			},
		],
	};
	createRoot(host).render(FormRenderer({ config: engine.validateForm(config), engine }));
	await expect.poll(() => host.querySelectorAll('.se-form-array__item')).toHaveLength(3);
	const arrayHost = host.querySelector('se-form-array') as SeFormArray;
	const form = new FormController(arrayHost);
	await expect.poll(() => form.container).toBeTruthy();
	return { host, container: containerOf(arrayHost), arrayHost };
}

function rowsById(host: HTMLElement) {
	return new Map(
		[...host.querySelectorAll<HTMLElement>('.se-form-array__item')].map((row) => [
			row.getAttribute('data-se-row-id') ?? '',
			row,
		]),
	);
}

function inputOf(row: HTMLElement) {
	return row.querySelector<HTMLInputElement>('input')!;
}

test('adding, removing and reordering array rows keeps the other rows, their values and focus', async () => {
	const { host, container } = await mountArray();
	const array = container.fieldArray('contacts');
	const initial = rowsById(host);
	const [idA, idB, idC] = [...initial.keys()];
	const inputs = new Map([...initial].map(([id, row]) => [id, inputOf(row)]));
	inputs.get(idC!)!.focus();

	array.append('d');
	await expect.poll(() => host.querySelectorAll('.se-form-array__item')).toHaveLength(4);
	let rows = rowsById(host);
	for (const id of [idA!, idB!, idC!]) {
		expect(rows.get(id)).toBe(initial.get(id));
		expect(inputOf(rows.get(id)!)).toBe(inputs.get(id));
	}
	expect(document.activeElement).toBe(inputs.get(idC!));

	array.remove(0);
	await expect.poll(() => host.querySelectorAll('.se-form-array__item')).toHaveLength(3);
	rows = rowsById(host);
	expect(rows.has(idA!)).toBe(false);
	for (const id of [idB!, idC!]) {
		expect(rows.get(id)).toBe(initial.get(id));
		expect(inputOf(rows.get(id)!)).toBe(inputs.get(id));
	}
	expect([...host.querySelectorAll('input')].map((input) => input.value)).toEqual(['b', 'c', 'd']);
	expect(document.activeElement).toBe(inputs.get(idC!));

	array.swap(0, 1);
	await expect.poll(() => [...host.querySelectorAll('input')].map((input) => input.value)).toEqual(['c', 'b', 'd']);
	rows = rowsById(host);
	for (const id of [idB!, idC!]) expect(rows.get(id)).toBe(initial.get(id));
	expect([...host.querySelectorAll<HTMLElement>('.se-form-array__remove')].map((b) => b.ariaLabel)).toEqual([
		'Remove item 1',
		'Remove item 2',
		'Remove item 3',
	]);
});

test('adding a row does not touch the rows already rendered', async () => {
	const { host, container } = await mountArray();
	const records: MutationRecord[] = [];
	const observer = new MutationObserver((batch) => records.push(...batch));
	for (const row of rowsById(host).values()) {
		observer.observe(row, { subtree: true, childList: true, attributes: true, characterData: true });
	}
	container.fieldArray('contacts').append('d');
	await expect.poll(() => host.querySelectorAll('.se-form-array__item')).toHaveLength(4);
	await new Promise((resolve) => setTimeout(resolve, 50));
	observer.disconnect();
	const rowOwned = records.filter(
		({ target }) => !(target as Element).matches('.rui-input, .rui-label, .rui-field__error'),
	);
	expect(
		rowOwned.map(({ target, type, attributeName }) => `${(target as Element).tagName}:${type}:${attributeName}`),
	).toEqual([]);
});

test('existing rows follow a change to the array config', async () => {
	const { host, arrayHost } = await mountArray();
	const rows = [...rowsById(host).values()];
	arrayHost.config = { ...arrayHost.config, disabled: true, removeButtonText: 'Drop' };
	await expect
		.poll(() => [...host.querySelectorAll<HTMLInputElement>('input')].every((input) => input.disabled))
		.toBe(true);
	const removes = [...host.querySelectorAll<HTMLButtonElement>('.se-form-array__remove')];
	expect(removes.map((button) => button.disabled)).toEqual([true, true, true]);
	expect(removes.map((button) => button.getAttribute('aria-label'))).toEqual(['Drop 1', 'Drop 2', 'Drop 3']);
	expect([...rowsById(host).values()]).toEqual(rows);
});

test('a scalar array that gains named children names its fields by child', async () => {
	const { host, container, arrayHost } = await mountArray();
	Reflect.set(arrayHost, 'config', {
		...arrayHost.config,
		elements: [
			{ $type: 'input', name: 'first', label: 'First' },
			{ $type: 'input', name: 'second', label: 'Second' },
		],
	});
	await expect
		.poll(() => [...host.querySelectorAll('input')].map((input) => input.name))
		.toEqual([
			'contacts.0.first',
			'contacts.0.second',
			'contacts.1.first',
			'contacts.1.second',
			'contacts.2.first',
			'contacts.2.second',
		]);
	const input = host.querySelector<HTMLInputElement>('input[name="contacts.0.second"]')!;
	input.value = 'typed';
	input.dispatchEvent(new Event('input', { bubbles: true }));
	await expect.poll(() => container.getValue('contacts.0.second')).toBe('typed');
});

test('typing into a row survives a sibling being added', async () => {
	const { host, container } = await mountArray();
	const first = inputOf([...rowsById(host).values()][0]!);
	first.focus();
	first.value = 'typed';
	first.dispatchEvent(new Event('input', { bubbles: true }));
	container.fieldArray('contacts').append('d');
	await expect.poll(() => host.querySelectorAll('.se-form-array__item')).toHaveLength(4);
	expect(inputOf([...rowsById(host).values()][0]!)).toBe(first);
	expect(first.value).toBe('typed');
	expect(document.activeElement).toBe(first);
});

test('a row added on the client starts its field from the child default', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({
		id: 'roles',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{
						$type: 'arrayElements',
						name: 'members',
						label: 'Members',
						elements: [
							{ $type: 'input', name: 'name', label: 'Name' },
							{ $type: 'input', name: 'role', label: 'Role', defaultValue: 'Viewer' },
						],
					},
				],
			},
		],
	});
	createRoot(host).render(FormRenderer({ config, engine }));
	const arrayHost = host.querySelector('se-form-array') as SeFormArray;
	await expect.poll(() => new FormController(arrayHost).container).toBeTruthy();
	host.querySelector<HTMLElement>('.se-form-array__add')!.click();
	await expect.poll(() => host.querySelector<HTMLInputElement>('input[name="members.0.role"]')?.value).toBe('Viewer');
});

test('a row added on the client renders its number default as its value, so a default off the step grid is valid', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({
		id: 'rates',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{
						$type: 'arrayElements',
						name: 'rates',
						label: 'Rates',
						minItems: 1,
						elements: [
							{ $type: 'number', name: 'rate', label: 'Rate', step: 1, defaultValue: 1.5 },
							{ $type: 'input', name: 'note', label: 'Note' },
						],
					},
				],
			},
		],
	});
	createRoot(host).render(FormRenderer({ config, engine }));
	const arrayHost = host.querySelector('se-form-array') as SeFormArray;
	await expect.poll(() => new FormController(arrayHost).container).toBeTruthy();
	host.querySelector<HTMLElement>('.se-form-array__add')!.click();
	const added = () => host.querySelector<HTMLInputElement>('input[name="rates.1.rate"]');
	await expect.poll(() => added()?.value).toBe('1.5');

	expect(added()!.getAttribute('value')).toBe('1.5');
	expect(added()!.validity.stepMismatch).toBe(false);
	expect(await containerOf(arrayHost).validate()).toEqual({ outcome: 'passed' });
});

test('a row added on the client to a list its start values leave out carries no config row', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({
		id: 'team',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', name: 'title', label: 'Title' },
					{
						$type: 'arrayElements',
						name: 'members',
						label: 'Members',
						defaultValue: [{ name: 'From config', role: 'Owner' }],
						elements: [
							{ $type: 'input', name: 'name', label: 'Name' },
							{ $type: 'input', name: 'role', label: 'Role' },
						],
					},
				],
			},
		],
	});
	createRoot(host).render(FormRenderer({ config, engine, snapshot: { values: { title: 'Typed' }, rowIds: {} } }));
	const arrayHost = host.querySelector('se-form-array') as SeFormArray;
	await expect.poll(() => new FormController(arrayHost).container).toBeTruthy();
	expect(host.querySelectorAll('.se-form-array__item')).toHaveLength(0);
	host.querySelector<HTMLElement>('.se-form-array__add')!.click();
	const added = () => host.querySelector<HTMLInputElement>('input[name="members.0.name"]');
	await expect.poll(() => added()).toBeTruthy();

	expect(added()!.getAttribute('value') ?? '').toBe('');
	expect(added()!.value).toBe('');
});

function createMeta(titles: string[]): FormMeta {
	return { id: 'wizard', steps: titles.map((title, index) => ({ id: `step-${index}`, title })) };
}

test('navigating a wizard keeps the step indicator nodes and only changes their state attributes', async () => {
	const meta = createMeta(['One', 'Two', 'Three']);
	const element = new StepIndicatorsElement();
	element.meta = meta;
	element.slotConfig = z.parse(StepIndicatorsConfigSchema, {});
	Reflect.set(element, 'instance', instanceAt(meta, 0));
	document.body.append(element);
	await expect.poll(() => element.querySelectorAll('.se-step-indicators__item')).toHaveLength(3);
	const items = [...element.querySelectorAll('.se-step-indicators__item')];
	const buttons = items.map((item) => item.querySelector('button')!);
	expect(buttons[0]?.getAttribute('aria-current')).toBe('step');

	const records: MutationRecord[] = [];
	const observer = new MutationObserver((batch) => records.push(...batch));
	observer.observe(element, { subtree: true, childList: true, attributes: true, characterData: true });
	Reflect.set(element, 'instance', instanceAt(meta, 1));
	element.requestUpdate();
	await expect.poll(() => buttons[1]?.getAttribute('aria-current')).toBe('step');
	await new Promise((resolve) => setTimeout(resolve, 50));
	observer.disconnect();
	const structural = records.filter(
		(record) => record.type === 'childList' && (record.target as Element).matches('ol, li'),
	);
	expect(structural).toEqual([]);
	expect([...element.querySelectorAll('.se-step-indicators__item')]).toEqual(items);
	expect(items.map((item) => item.querySelector('button'))).toEqual(buttons);
	expect(buttons[0]?.hasAttribute('aria-current')).toBe(false);
	expect(buttons[0]?.dataset.completed).toBeDefined();
});

test('step indicators follow a change to their config', async () => {
	const meta = createMeta(['One', 'Two']);
	const element = new StepIndicatorsElement();
	element.meta = meta;
	element.slotConfig = z.parse(StepIndicatorsConfigSchema, {});
	Reflect.set(element, 'instance', instanceAt(meta, 0));
	document.body.append(element);
	await expect.poll(() => element.querySelectorAll('.se-step-indicators__number')).toHaveLength(2);
	const items = [...element.querySelectorAll('.se-step-indicators__item')];
	element.slotConfig = z.parse(StepIndicatorsConfigSchema, { showStepNumbers: false });
	await expect.poll(() => element.querySelectorAll('.se-step-indicators__number')).toHaveLength(0);
	expect([...element.querySelectorAll('.se-step-indicators__item')]).toEqual(items);
});
