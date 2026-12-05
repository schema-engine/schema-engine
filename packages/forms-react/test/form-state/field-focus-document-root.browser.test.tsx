import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';

const engine = createFormEngine({ elements: [InputElementRegistration] });
const config = engine.validateForm({
	id: 'document-root',
	steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'input', id: 'name', name: 'name', label: 'Name' }] }],
});

const frames: HTMLIFrameElement[] = [];
afterEach(() => frames.splice(0).forEach((frame) => frame.remove()));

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
