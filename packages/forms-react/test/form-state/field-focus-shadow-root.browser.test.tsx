import { createRoot, type Root } from 'react-dom/client';
import { act } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { FormFieldEvent } from '@schema-engine/forms/state-container';
import { useFormField } from '@/hooks/form-state';
import { ContainerHarness, createTestContainer } from '../utils/container-harness';

function Name() {
	const { focusProps, fieldProps } = useFormField({ $type: 'input', name: 'name', id: 'name' }, { controlled: true });
	return (
		<div {...focusProps}>
			<input aria-label="Name" {...fieldProps} />
		</div>
	);
}

function Other() {
	const { focusProps, fieldProps } = useFormField(
		{ $type: 'input', name: 'other', id: 'other' },
		{ controlled: true },
	);
	return (
		<div {...focusProps}>
			<input aria-label="Other" {...fieldProps} />
		</div>
	);
}

const hosts: HTMLElement[] = [];
const roots: Root[] = [];
afterEach(async () => {
	await act(async () => roots.splice(0).forEach((root) => root.unmount()));
	hosts.splice(0).forEach((host) => host.remove());
});

/** Renders the form inside a shadow root, where `document.activeElement` is the host and not the input. */
async function mountInShadowRoot() {
	const container = createTestContainer({
		defaults: { name: '', other: '' },
		elements: [
			{ $type: 'input', name: 'name', id: 'name' },
			{ $type: 'input', name: 'other', id: 'other' },
		],
	});
	const blur = vi.spyOn(container, 'blur');
	const host = document.createElement('div');
	document.body.append(host);
	hosts.push(host);
	const shadow = host.attachShadow({ mode: 'open' });
	await act(async () => {
		const root = createRoot(shadow);
		roots.push(root);
		root.render(
			<ContainerHarness container={container}>
				<Name />
				<Other />
			</ContainerHarness>,
		);
	});
	const input = shadow.querySelector('input');
	if (!input) throw new Error('The form did not mount.');
	return { container, blur, input };
}

test('a window or tab focus loss is not a leave in a shadow root, where the document reports the host as active', async () => {
	const { container, blur, input } = await mountInShadowRoot();
	input.focus();
	expect(container.getFocusedPath()).toBe('name');

	input.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: null }));

	expect(blur).not.toHaveBeenCalled();
	expect(container.getFocusedPath()).toBe('name');
});

test('tabbing from one field to another inside the same shadow root commits the first and enters the second', async () => {
	const { container, input } = await mountInShadowRoot();
	const events: FormFieldEvent[] = [];
	container.subscribeFieldEvents((event) => events.push(event));
	const shadow = input.getRootNode() as ShadowRoot;

	input.focus();
	container.setValue('name', 'Ada');
	await userEvent.tab();
	expect(shadow.activeElement).toBe(shadow.querySelectorAll('input')[1]);

	expect(events).toEqual([
		{ type: 'focus', path: 'name', source: 'user' },
		{ type: 'commit', path: 'name', value: 'Ada', previous: '', source: 'user' },
		{ type: 'focus', path: 'other', source: 'user' },
	]);
	expect(container.getFocusedPath()).toBe('other');
});
