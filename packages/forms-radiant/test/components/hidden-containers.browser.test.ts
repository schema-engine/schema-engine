import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { addressControls, hiddenContainerConfig, hiddenContainerDefaults } from '../support/hidden-container-form';
import { containerOf } from './mount-field';

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

const controlOf = (root: ParentNode, name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]`);

const isShown = (root: ParentNode, name: string) => controlOf(root, name)?.checkVisibility() ?? false;

async function mount() {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	const submitted = vi.fn();
	const seenShown = new Set<string>();
	const observer = new MutationObserver(() => {
		for (const name of addressControls) if (isShown(host, name)) seenShown.add(name);
	});
	observer.observe(host, { subtree: true, childList: true, attributes: true });
	onTestFinished(() => observer.disconnect());
	root.render(
		FormRenderer({
			config: engine.validateForm(hiddenContainerConfig),
			engine,
			defaultValues: hiddenContainerDefaults,
			onSubmit: (values: unknown) => submitted(values),
		}),
	);
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	const container = containerOf(form.host);
	const send = () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
	return { host, container, submitted, send, seenShown };
}

test('a container hidden at first render holds its fields, which show when it does', async () => {
	const { host, container, seenShown } = await mount();

	await expect.poll(() => addressControls.filter((name) => controlOf(host, name))).toEqual(addressControls);
	expect(addressControls.filter((name) => isShown(host, name))).toEqual([]);
	expect([...seenShown]).toEqual([]);

	container.setValue('mode', 'yes');
	await expect.poll(() => addressControls.filter((name) => isShown(host, name))).toEqual(addressControls);

	container.setValue('address.street', 'none');
	await expect.poll(() => isShown(host, 'address.note')).toBe(false);

	container.setValue('mode', '');
	await expect.poll(() => addressControls.filter((name) => isShown(host, name))).toEqual([]);
});

test('the fields of a hidden container take no part in validation or submission until it shows', async () => {
	const { host, container, submitted, send } = await mount();
	await expect.poll(() => controlOf(host, 'address.street')).toBeTruthy();
	expect(container.getSnapshot().dirty).toEqual({});

	send();

	await expect.poll(() => submitted.mock.calls.length).toBe(1);
	const values = submitted.mock.calls[0]![0] as Record<string, unknown>;
	expect(values).not.toHaveProperty('address');
	expect(values).not.toHaveProperty('extras');
	expect(values.people).toEqual([{ kind: 'person' }]);

	container.setValue('mode', 'yes');
	await expect.poll(() => isShown(host, 'address.street')).toBe(true);
	const refused = vi.fn();
	host.addEventListener('se-action-submit-invalid', refused);
	send();

	await expect.poll(() => refused).toHaveBeenCalledOnce();
	expect(container.getSnapshot().errors['address.street']?.message).toBe('Street is required');
	expect(submitted).toHaveBeenCalledTimes(1);

	container.setValue('address.street', 'Main');
	send();
	await expect.poll(() => submitted.mock.calls.length).toBe(2);
	expect(submitted.mock.calls[1]![0]).toMatchObject({
		address: { street: 'Main', phones: ['123'] },
		extras: ['x'],
	});
});

test('a hidden fieldset in an array row and a hidden array hold their fields', async () => {
	const { host, container } = await mount();

	await expect.poll(() => controlOf(host, 'people.0.company.vat')).toBeTruthy();
	await expect.poll(() => controlOf(host, 'extras.0')).toBeTruthy();
	expect(isShown(host, 'people.0.company.vat')).toBe(false);
	expect(isShown(host, 'extras.0')).toBe(false);

	container.setValue('people.0.kind', 'org');
	container.setValue('mode', 'yes');
	await expect.poll(() => isShown(host, 'people.0.company.vat')).toBe(true);
	await expect.poll(() => isShown(host, 'extras.0')).toBe(true);

	container.fieldArray('people').append({ kind: 'person' });
	await expect.poll(() => controlOf(host, 'people.1.company.vat')).toBeTruthy();
	expect(isShown(host, 'people.1.company.vat')).toBe(false);
	container.setValue('people.1.kind', 'org');
	await expect.poll(() => isShown(host, 'people.1.company.vat')).toBe(true);
});

test('a row that moves keeps its hidden fieldset hidden', async () => {
	const { host, container } = await mount();
	await expect.poll(() => controlOf(host, 'people.0.company.vat')).toBeTruthy();
	container.fieldArray('people').append({ kind: 'person' });
	container.setValue('people.0.kind', 'org');
	await expect.poll(() => isShown(host, 'people.0.company.vat')).toBe(true);

	container.fieldArray('people').remove(0);

	await expect.poll(() => host.querySelectorAll('input[name$=".company.vat"]')).toHaveLength(1);
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(isShown(host, 'people.0.company.vat')).toBe(false);
});
