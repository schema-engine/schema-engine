import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { useFormContext } from '@/hooks';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { Dropzone, DropzoneEmptyState } from '../../../../registry/shared/primitives/drop-zone';

const engine = createFormEngine({ elements: schemaFormRegistrations });

/** Moves focus to the drop zone from code, as an application does. */
function FocusFiles() {
	const { setFocus } = useFormContext();
	return (
		<button type="button" onClick={() => setFocus('files')}>
			Focus files
		</button>
	);
}

function renderForm(dropZone: Record<string, unknown> = {}) {
	const config = engine.validateForm({
		id: 'upload',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'drop-zone', id: 'files', name: 'files', label: 'Files', ...dropZone },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});
	const onSubmit = vi.fn();
	const view = render(
		<FormRenderer config={config} engine={engine} onSubmit={onSubmit}>
			<FocusFiles />
		</FormRenderer>,
	);
	const zone = () => view.container.querySelector<HTMLElement>('[data-slot="dropzone"]');
	return { view, zone: zone(), currentZone: zone, onSubmit };
}

describe('Drop zone label', () => {
	test('names the zone and binds it, so the label resolves to the one element that takes focus', () => {
		const { view, zone } = renderForm();
		const label = screen.getByText('Files') as HTMLLabelElement;

		expect(zone).not.toBeNull();
		expect(label.control, 'the label binds the zone').toBe(zone);
		expect(screen.getByLabelText('Files'), 'the label names the zone').toBe(zone);
		expect(view.container.querySelectorAll('#files'), 'one element carries the id').toHaveLength(1);
	});

	test('focuses the zone when the label is pressed', async () => {
		const { zone } = renderForm();

		await userEvent.click(screen.getByText('Files'));

		expect(document.activeElement).toBe(zone);
	});
});

describe('Drop zone file input', () => {
	test('stays outside the button and out of the accessibility tree, so the zone is its one control', () => {
		const { view, zone } = renderForm();
		const input = view.container.querySelector('input[type="file"]');

		expect(input).not.toBeNull();
		expect(zone?.querySelector('input'), 'a button holds no control').toBeNull();
		expect(input).toHaveAttribute('aria-hidden', 'true');
	});
});

describe('Drop zone state', () => {
	test("a failed submit focuses the zone, which says it is invalid and carries the field's description reference", async () => {
		const { zone, onSubmit } = renderForm({ rules: [{ $type: 'required', message: 'Required' }] });
		expect(zone, 'the zone says it is valid before a submit').toHaveAttribute('aria-invalid', 'false');

		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await screen.findByText('Required');
		expect(onSubmit).not.toHaveBeenCalled();
		expect(document.activeElement, 'the form focuses the zone').toBe(zone);
		expect(zone).toHaveAttribute('aria-invalid', 'true');
		expect(
			zone?.getAttribute('aria-describedby')?.split(' '),
			"the zone lists the field's description reference",
		).toContain('files-error');
	});

	test('describes the zone with what it shows, so a chosen file is announced beside the label', async () => {
		const { view, currentZone } = renderForm();
		const input = view.container.querySelector<HTMLInputElement>('input[type="file"]');

		fireEvent.change(input!, {
			target: { files: [new File(['hello'], 'report.pdf', { type: 'application/pdf' })] },
		});
		await screen.findByText('report.pdf');

		expect(currentZone()).toHaveAccessibleName('Files');
		expect(currentZone()).toHaveAccessibleDescription(/report\.pdf/);
	});

	test('setFocus focuses the zone after a file is chosen, which renders the zone again', async () => {
		const { view, zone, currentZone } = renderForm({ maxFiles: 2 });
		const input = view.container.querySelector<HTMLInputElement>('input[type="file"]');
		const file = new File(['hello'], 'report.pdf', { type: 'application/pdf' });

		fireEvent.change(input!, { target: { files: [file] } });
		await screen.findByText('report.pdf');
		await waitFor(() => expect(currentZone(), 'the zone is a new element').not.toBe(zone));

		await userEvent.click(screen.getByRole('button', { name: 'Focus files' }));

		expect(document.activeElement).toBe(currentZone());
	});
});

describe('Drop zone without a label', () => {
	test('is named by the text it shows, which it does not repeat as its description', () => {
		const view = render(
			<Dropzone>
				<DropzoneEmptyState />
			</Dropzone>,
		);
		const zone = view.container.querySelector<HTMLElement>('[data-slot="dropzone"]');

		expect(zone, 'the text it shows is its name, so it is not also its description').not.toHaveAttribute(
			'aria-describedby',
		);
	});
});
