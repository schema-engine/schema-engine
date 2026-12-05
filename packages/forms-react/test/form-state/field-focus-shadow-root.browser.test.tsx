import { createRoot, type Root } from 'react-dom/client';
import { act } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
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

const hosts: HTMLElement[] = [];
const roots: Root[] = [];
afterEach(async () => {
	await act(async () => roots.splice(0).forEach((root) => root.unmount()));
	hosts.splice(0).forEach((host) => host.remove());
});

/** Renders the form inside a shadow root, where `document.activeElement` is the host and not the input. */
async function mountInShadowRoot() {
	const container = createTestContainer({
		defaults: { name: '' },
		elements: [{ $type: 'input', name: 'name', id: 'name' }],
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
