import { afterEach, describe, expect, test } from 'vitest';
import { createFieldRegistry } from '@/hooks/form-state/field-registry';
import { createTestContainer } from '../utils/container-harness';

const listener = {
	onFocus: () => undefined,
	onBlur: () => undefined,
	focus: (element: HTMLElement) => element.focus(),
};
const registryOf = () => createFieldRegistry(createTestContainer({ defaults: {} }));

const elements: HTMLElement[] = [];
const control = (): HTMLInputElement => {
	const input = document.createElement('input');
	document.body.append(input);
	elements.push(input);
	return input;
};
afterEach(() => elements.splice(0).forEach((element) => element.remove()));

describe('the field registry', () => {
	test('focusFirst takes a path with controls below it, such as an array with a rule of its own, and the first in document order', () => {
		const registry = registryOf();
		const first = control();
		const second = control();
		registry.register('other', second, { mode: 'controlled' }, listener);
		registry.register('contacts.0.email', first, { mode: 'controlled' }, listener);

		registry.focusFirst(['other', 'contacts']);

		expect(first).toHaveFocus();
	});

	test("focusFirst moves focus with a field's own focus, in the document order of the element it registered", () => {
		const registry = registryOf();
		const group = document.createElement('div');
		const segment = control();
		group.append(segment);
		document.body.prepend(group);
		elements.push(group);
		registry.register('other', control(), { mode: 'controlled' }, listener);
		registry.register(
			'when',
			group,
			{ mode: 'controlled' },
			{ ...listener, focus: (root) => root.querySelector('input')?.focus() },
		);

		registry.focusFirst(['other', 'when']);

		expect(segment).toHaveFocus();
	});

	test('a control that unmounts hands its path back to the one that registered before it', () => {
		const registry = registryOf();
		const earlier = control();
		const later = control();
		registry.register('name', earlier, { mode: 'controlled' }, listener);
		const release = registry.register('name', later, { mode: 'controlled' }, listener);

		release();
		registry.focus('name');

		expect(earlier).toHaveFocus();
	});

	test('reports the focus it moves itself as the program, whichever way it moves it, and any other focus as the user', () => {
		const container = createTestContainer({ defaults: { name: '', email: '' } });
		const registry = createFieldRegistry(container);
		const sources: string[] = [];
		container.subscribeFieldEvents((event) => {
			if (event.type === 'focus') sources.push(`${event.path}:${event.source}`);
		});
		const name = control();
		const email = control();
		const stop = registry.mount(document);
		for (const [path, element] of [
			['name', name],
			['email', email],
		] as const) {
			const listener = {
				onFocus: () => undefined,
				onBlur: () => undefined,
				focus: (element: HTMLElement) => element.focus(),
			};
			element.addEventListener('focusin', (event) => registry.claim(path, event, listener));
			element.addEventListener('focusout', (event) =>
				registry.release(path, event as FocusEvent, listener, element),
			);
			registry.register(path, element, { mode: 'controlled' }, listener);
		}

		registry.focus('name');
		registry.focusFirst(['email']);
		registry.focusWithin('name');
		name.blur();
		email.focus();

		expect(sources).toEqual(['name:program', 'email:program', 'name:program', 'email:user']);
		stop();
	});
});
