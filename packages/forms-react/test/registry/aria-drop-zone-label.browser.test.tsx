import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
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

describe('React Aria drop zone state', () => {
	test('puts the field ref and its state attributes on the zone', () => {
		let registered: HTMLElement | null = null;
		const view = render(
			<Dropzone
				id="files"
				ref={(element) => {
					registered = element;
				}}
				aria-invalid
				aria-describedby="files-error"
			>
				<DropzoneEmptyState />
			</Dropzone>,
		);
		const zone = view.container.querySelector<HTMLElement>('[data-slot="dropzone"]');

		expect(registered, 'the ref holds the zone').toBe(zone);
		expect(zone, 'React Aria drops aria-invalid, so the zone marks itself').toHaveAttribute('data-invalid');
		expect(
			zone?.getAttribute('aria-describedby')?.split(' '),
			"the zone lists the field's description reference",
		).toContain('files-error');
	});
});

describe('React Aria drop zone without a label', () => {
	test('is named by the text it shows, which it does not repeat as its description', () => {
		const view = render(
			<Dropzone>
				<DropzoneEmptyState />
			</Dropzone>,
		);
		const zone = view.container.querySelector<HTMLElement>('[data-slot="dropzone"]');

		expect(zone).toHaveAccessibleName(/Upload/);
		expect(zone).not.toHaveAccessibleDescription();
	});
});

describe('React Aria drop zone refusals', () => {
	const file = (name: string, size: number) => new File(['x'.repeat(size)], name);

	test('reports a file from the chooser that is over the maximum size, and takes none', async () => {
		const onDrop = vi.fn();
		const onError = vi.fn();
		const view = render(
			<Dropzone maxSize={4} onDrop={onDrop} onError={onError}>
				<DropzoneEmptyState />
			</Dropzone>,
		);

		await userEvent.upload(
			view.container.querySelector<HTMLInputElement>('input[type="file"]')!,
			file('big.txt', 10),
		);

		expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/less than/) }));
		expect(onDrop).not.toHaveBeenCalled();
	});

	test('takes the files of a selection that fit, and reports the one that does not', async () => {
		const onDrop = vi.fn();
		const onError = vi.fn();
		const view = render(
			<Dropzone maxSize={4} maxFiles={2} onDrop={onDrop} onError={onError}>
				<DropzoneEmptyState />
			</Dropzone>,
		);

		await userEvent.upload(view.container.querySelector<HTMLInputElement>('input[type="file"]')!, [
			file('small.txt', 2),
			file('big.txt', 10),
		]);

		expect(onDrop).toHaveBeenCalledWith([expect.objectContaining({ name: 'small.txt' })]);
		expect(onError).toHaveBeenCalledOnce();
	});

	test.each([
		['a type the zone does not list', file('notes.txt', 2), false],
		['a type its wildcard covers', new File(['x'], 'photo.png', { type: 'image/png' }), true],
		['an extension it lists', new File(['x'], 'scan.PDF'), true],
	])('applies accept to %s', async (_, upload, taken) => {
		const onDrop = vi.fn();
		const onError = vi.fn();
		const view = render(
			<Dropzone accept={{ 'image/*': [], 'application/pdf': ['.pdf'] }} onDrop={onDrop} onError={onError}>
				<DropzoneEmptyState />
			</Dropzone>,
		);

		await userEvent.upload(view.container.querySelector<HTMLInputElement>('input[type="file"]')!, upload);

		if (taken) {
			expect(onDrop).toHaveBeenCalledWith([upload]);
			expect(onError).not.toHaveBeenCalled();
		} else {
			expect(onDrop).not.toHaveBeenCalled();
			expect(onError).toHaveBeenCalledWith(
				expect.objectContaining({ message: expect.stringMatching(/type must be/i) }),
			);
		}
	});
});
