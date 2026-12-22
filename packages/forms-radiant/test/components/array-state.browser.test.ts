import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormArrayElements } from '@/elements/inputs/form-array-elements';
import { ArrayElementRegistration } from '@/elements/inputs/form-array-elements.registration';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/registrations';
import { disabledArrayConfig, disabledArrayDefaults } from '../support/disabled-array-form';
import { containerOf, fieldOf, hasFieldOf, isFieldDisabled } from './mount-field';

const engine = createFormEngine({ elements: schemaFormRegistrations });
const lockingEngine = createFormEngine({
	elements: schemaFormRegistrations.map((registration) =>
		registration === ArrayElementRegistration
			? {
					...ArrayElementRegistration,
					render: (config: Parameters<typeof FormArrayElements>[0]) =>
						FormArrayElements({ ...config, disabled: true }),
				}
			: registration,
	),
});

/** The add and remove buttons of the array of `people` and of the array inside its first row, by whether each is disabled. */
const buttons = (root: ParentNode) =>
	[...root.querySelectorAll<HTMLButtonElement>('.se-form-array__add, .se-form-array__remove')].map(
		(button) => button.disabled,
	);

async function mount(mode: string, using: typeof engine = engine) {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	root.render(
		FormRenderer({
			config: using.validateForm(disabledArrayConfig),
			engine: using,
			defaultValues: { ...disabledArrayDefaults, mode },
		}),
	);
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await expect.poll(() => hasFieldOf(host, 'people.0.tags.0')).toBe(true);
	const add = () => [...host.querySelectorAll<HTMLButtonElement>('.se-form-array__add')].at(-1)!;
	return { host, container: containerOf(form.host), add };
}

test('an array its own render disables stays disabled when a constraint on it changes', async () => {
	const { host, container } = await mount('', lockingEngine);
	await expect.poll(() => buttons(host)).toEqual([true, true, true, true]);

	container.setValue('mode', 'lock');
	container.setValue('mode', '');
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(buttons(host)).toEqual([true, true, true, true]);
});

const marker = (root: ParentNode) =>
	root.querySelector<HTMLElement>('.se-form-array-field__label [data-se-required-marker]')!;

test('the add and remove buttons of an array follow a disable constraint that changes', async () => {
	const { host, container } = await mount('');
	await expect.poll(() => buttons(host)).toEqual([false, false, false, false]);

	container.setValue('mode', 'lock');
	await expect.poll(() => buttons(host)).toEqual([true, true, true, true]);

	container.setValue('mode', '');
	await expect.poll(() => buttons(host)).toEqual([false, false, false, false]);
});

test('an array disabled at first render is usable once the constraint releases it, and so is a row added then', async () => {
	const { host, container, add } = await mount('lock');
	await expect.poll(() => buttons(host)).toEqual([true, true, true, true]);

	container.setValue('mode', '');
	await expect.poll(() => buttons(host)).toEqual([false, false, false, false]);

	add().click();
	await expect.poll(() => hasFieldOf(host, 'people.1.code')).toBe(true);
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(['people.1.kind', 'people.1.code'].filter((name) => isFieldDisabled(fieldOf(host, name)))).toEqual([]);
	expect(buttons(host).filter(Boolean)).toEqual([]);
});

test('the required marker of an array follows a require constraint that changes', async () => {
	const { host, container } = await mount('');
	expect(marker(host).hidden).toBe(true);

	container.setValue('mode', 'need');
	await expect.poll(() => marker(host).hidden).toBe(false);

	container.setValue('mode', '');
	await expect.poll(() => marker(host).hidden).toBe(true);
});

test('an array that moves in the document keeps the rows it has', async () => {
	const { host } = await mount('');
	const input = () => host.querySelector('input[name="people.0.kind"]');
	const before = input();
	const elsewhere = document.createElement('section');
	document.body.append(elsewhere);
	onTestFinished(() => elsewhere.remove());

	elsewhere.append(host);
	await new Promise((resolve) => setTimeout(resolve, 50));

	expect(input()).toBe(before);
});

const ownLockingEngine = createFormEngine({
	elements: schemaFormRegistrations.map((registration) =>
		registration === ArrayElementRegistration
			? {
					...ArrayElementRegistration,
					render: (config: Parameters<typeof FormArrayElements>[0]) =>
						FormArrayElements({ ...config, disabled: true, ownDisabled: true }),
				}
			: registration,
	),
});

test('an array its own render disables stays disabled, rows included, when the constraint active at first render releases', async () => {
	const { host, container } = await mount('lock', ownLockingEngine);
	const disabled = () => [
		...buttons(host),
		...['people.0.kind', 'people.0.code', 'people.0.tags.0'].map((name) =>
			Boolean(host.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.disabled),
		),
	];
	await expect.poll(disabled).toEqual(Array.from({ length: 7 }, () => true));

	container.setValue('mode', '');
	await new Promise((resolve) => setTimeout(resolve, 50));

	expect(disabled()).toEqual(Array.from({ length: 7 }, () => true));
});
