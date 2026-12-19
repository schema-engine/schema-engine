import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

const engine = createFormEngine({ elements: schemaFormRegistrations });

function renderZone(dropZone: Record<string, unknown>) {
	const onSubmit = vi.fn();
	const view = render(
		<FormRenderer
			engine={engine}
			onSubmit={onSubmit}
			config={engine.validateForm({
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
			})}
		/>,
	);
	const input = () => view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
	const zone = () => screen.getByRole('button', { name: 'Files' });
	return { input, zone, onSubmit };
}

const file = (name: string, size: number) => new File(['x'.repeat(size)], name, { type: 'text/plain' });

describe('Drop zone field', () => {
	test('says why a file larger than the maximum size was not taken, and keeps its value', async () => {
		const { input, zone, onSubmit } = renderZone({ maxSize: 4 });

		await userEvent.upload(input(), file('big.txt', 10));

		const message = await screen.findByRole('alert');
		expect(message.textContent).toMatch(/larger than 4 bytes/i);
		expect(screen.queryByText('big.txt')).toBeNull();
		expect(zone(), 'the zone says it is invalid').toHaveAttribute('aria-invalid', 'true');
		expect(zone().getAttribute('aria-describedby')?.split(' '), 'and points at the message').toContain(message.id);
		expect(message.id).not.toBe('');

		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		expect(onSubmit.mock.calls[0]?.[0], 'a refused file is not a value').toEqual({});
	});

	test('takes the files that fit and explains the one that does not', async () => {
		const { input } = renderZone({ maxSize: 4, maxFiles: 3 });

		await userEvent.upload(input(), [file('small.txt', 2), file('big.txt', 10)]);

		expect(await screen.findByText('small.txt')).toBeInTheDocument();
		expect(screen.getByRole('alert').textContent).toMatch(/larger than 4 bytes/i);
	});

	test('drops the message once a file is taken', async () => {
		const { input } = renderZone({ maxSize: 4 });
		await userEvent.upload(input(), file('big.txt', 10));
		await screen.findByRole('alert');

		await userEvent.upload(input(), file('ok.txt', 2));

		expect(await screen.findByText('ok.txt')).toBeInTheDocument();
		expect(screen.queryByRole('alert')).toBeNull();
	});
});
