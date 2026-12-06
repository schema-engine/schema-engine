import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';
import { useFormField } from '@/hooks/form-state';
import { ContainerHarness, createTestContainer } from '../utils/container-harness';

const engine = createFormEngine({ elements: [InputElementRegistration] });
const config = engine.validateForm({
	id: 'document-root',
	steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'input', id: 'name', name: 'name', label: 'Name' }] }],
});

const frames: HTMLIFrameElement[] = [];
const roots: Root[] = [];
const hosts: HTMLElement[] = [];
afterEach(async () => {
	await act(async () => roots.splice(0).forEach((root) => root.unmount()));
	[...frames.splice(0), ...hosts.splice(0)].forEach((element) => element.remove());
});

/**
 * Renders the form with the document of a frame as the React root, as `hydrateRoot(document, ...)` does, so React
 * listens on the document itself and the form's own `focusin` listener is one more listener of the same target.
 */
async function mountInDocumentRoot(
	strict: boolean,
): Promise<{ container: FormStateContextValue['container']; field: HTMLInputElement }> {
	const frame = document.createElement('iframe');
	document.body.append(frame);
	frames.push(frame);
	const frameDocument = frame.contentDocument;
	if (!frameDocument) throw new Error('The frame has no document.');
	const probed: Partial<FormStateContextValue> = {};
	function Probe() {
		Object.assign(probed, useFormStateContext());
		return null;
	}
	const page = (
		<html lang="en">
			<body>
				<FormRenderer config={config} engine={engine}>
					<Probe />
				</FormRenderer>
			</body>
		</html>
	);
	let root: Root | undefined;
	await act(async () => {
		root = createRoot(frameDocument);
		root.render(strict ? <StrictMode>{page}</StrictMode> : page);
	});
	const field = frameDocument.querySelector('input');
	if (!probed.container || !field) throw new Error('The form did not mount.');
	return { container: probed.container, field };
}

test.each([false, true])(
	'the first focus of a form rendered into the document is heard (StrictMode: %s)',
	async (strict) => {
		const { container, field } = await mountInDocumentRoot(strict);
		const heard: string[] = [];
		container.subscribeFieldEvents((event) => heard.push(`${event.type} ${event.path}`));

		field.focus();

		expect(heard).toEqual(['focus name']);
	},
);

/** A field of two controls under one root that holds its `focusProps`. */
function Pair() {
	const { focusProps, fieldProps } = useFormField({ $type: 'input', name: 'name', id: 'name' }, { controlled: true });
	return (
		<fieldset {...focusProps}>
			<input aria-label="First" {...fieldProps} />
			<input aria-label="Second" />
		</fieldset>
	);
}

/** Renders the form from this document into a frame's body through a portal, so its nodes are of the frame's realm. */
async function mountInFrame() {
	const frame = document.createElement('iframe');
	document.body.append(frame);
	frames.push(frame);
	const frameDocument = frame.contentDocument;
	if (!frameDocument) throw new Error('The frame has no document.');
	const container = createTestContainer({
		defaults: { name: '' },
		elements: [{ $type: 'input', name: 'name', id: 'name' }],
	});
	const blur = vi.spyOn(container, 'blur');
	const host = document.createElement('div');
	document.body.append(host);
	hosts.push(host);
	await act(async () => {
		const root = createRoot(host);
		roots.push(root);
		root.render(
			createPortal(
				<ContainerHarness container={container} ownerDocument={frameDocument}>
					<Pair />
				</ContainerHarness>,
				frameDocument.body,
			),
		);
	});
	const [first, second] = Array.from(frameDocument.querySelectorAll('input'));
	if (!first || !second) throw new Error('The form did not mount.');
	return { container, blur, first, second };
}

describe("a form portaled into a frame, whose nodes are of the frame's realm", () => {
	test('moving between two controls of a field is not a blur', async () => {
		const { container, blur, first, second } = await mountInFrame();
		first.focus();

		second.focus();

		expect(blur).not.toHaveBeenCalled();
		expect(container.getFocusedPath()).toBe('name');
	});

	test('a window or tab focus loss is not a leave', async () => {
		const { container, blur, first } = await mountInFrame();
		first.focus();

		first.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));

		expect(blur).not.toHaveBeenCalled();
		expect(container.getFocusedPath()).toBe('name');
	});
});
