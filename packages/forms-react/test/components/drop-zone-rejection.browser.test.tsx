import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { useFormContext } from '@/hooks';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

const engine = createFormEngine({ elements: schemaFormRegistrations });

/** Writes the field from code, as an application does. */
function Controls() {
	const { reset, setValue } = useFormContext();
	return (
		<>
			<button type="button" onClick={() => reset()}>
				Reset form
			</button>
			<button type="button" onClick={() => setValue('files', [new File(['x'], 'from-code.txt')])}>
				Set from code
			</button>
		</>
	);
}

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
		>
			<Controls />
		</FormRenderer>,
	);
	const input = () => view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
	const zone = () => view.container.querySelector<HTMLElement>('[data-slot="dropzone"]')!;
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

	test('drops the message when the form is reset', async () => {
		const { input } = renderZone({ maxSize: 4 });
		await userEvent.upload(input(), file('ok.txt', 2));
		await screen.findByText('ok.txt');
		await userEvent.upload(input(), file('big.txt', 10));
		await screen.findByRole('alert');

		await userEvent.click(screen.getByRole('button', { name: 'Reset form' }));

		await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
	});

	test('drops the message when the value is set from code', async () => {
		const { input } = renderZone({ maxSize: 4 });
		await userEvent.upload(input(), file('big.txt', 10));
		await screen.findByRole('alert');

		await userEvent.click(screen.getByRole('button', { name: 'Set from code' }));

		expect(await screen.findByText('from-code.txt')).toBeInTheDocument();
		expect(screen.queryByRole('alert')).toBeNull();
	});

	test('shows the required error of a failed submit, not the message of a refusal before it', async () => {
		const { input, zone } = renderZone({ maxSize: 4, rules: [{ $type: 'required', message: 'Required' }] });
		await userEvent.upload(input(), file('big.txt', 10));
		await screen.findByText(/larger than 4 bytes/i);

		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		expect(await screen.findByText('Required')).toBeInTheDocument();
		expect(screen.queryByText(/larger than 4 bytes/i)).toBeNull();
		expect(zone().getAttribute('aria-describedby')?.split(' ')).toContain('files-error');
	});
});
