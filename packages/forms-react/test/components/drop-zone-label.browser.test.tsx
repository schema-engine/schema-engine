import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

const engine = createFormEngine({ elements: schemaFormRegistrations });

const config = engine.validateForm({
	id: 'upload',
	steps: [
		{ id: 'main', title: 'Main', elements: [{ $type: 'drop-zone', id: 'files', name: 'files', label: 'Files' }] },
	],
});

describe('Drop zone label', () => {
	test('names the zone and binds it, so the label resolves to the one element that takes focus', () => {
		const view = render(<FormRenderer config={config} engine={engine} />);
		const label = screen.getByText('Files') as HTMLLabelElement;
		const zone = view.container.querySelector<HTMLElement>('[data-slot="dropzone"]');

		expect(zone).not.toBeNull();
		expect(label.control, 'the label binds the zone').toBe(zone);
		expect(screen.getByLabelText('Files'), 'the label names the zone').toBe(zone);
		expect(view.container.querySelectorAll('#files'), 'one element carries the id').toHaveLength(1);
	});

	test('focuses the zone when the label is pressed', async () => {
		const view = render(<FormRenderer config={config} engine={engine} />);
		const zone = view.container.querySelector<HTMLElement>('[data-slot="dropzone"]');

		await userEvent.click(screen.getByText('Files'));

		expect(document.activeElement).toBe(zone);
	});
});
