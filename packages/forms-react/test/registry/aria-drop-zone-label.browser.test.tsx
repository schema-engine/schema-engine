import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { Dropzone, DropzoneEmptyState } from '../../../../registry/aria/primitives/drop-zone';

describe('React Aria drop zone label', () => {
	test('binds the zone, so a press on the label focuses it and the label names it', async () => {
		const view = render(
			<>
				<label htmlFor="files">Files</label>
				<Dropzone id="files">
					<DropzoneEmptyState />
				</Dropzone>
			</>,
		);
		const zone = view.container.querySelector<HTMLElement>('[data-slot="dropzone"]');

		expect(screen.getByText('Files')).toHaveProperty('control', zone);
		expect(screen.getByLabelText('Files')).toBe(zone);
		expect(view.container.querySelectorAll('#files'), 'one element carries the id').toHaveLength(1);

		await userEvent.click(screen.getByText('Files'));

		expect(document.activeElement).toBe(zone);
	});
});
