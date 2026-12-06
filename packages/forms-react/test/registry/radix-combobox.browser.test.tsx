import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { FormRenderer } from '@/components/internals/form-renderer';

/**
 * The Radix port ships the shared combobox with its own primitive.
 *
 * @remarks The config alias resolves the primitive to the Base UI port, whose export names the Radix one shares, so a browser-mode `vi.mock` can stand in for it.
 */
vi.mock(
	'@/components/ui/schema-engine/components/combobox',
	async () => await import('../../../../registry/radix/primitives/combobox'),
);

const engine = createFormEngine({ elements: schemaFormRegistrations });

const stars = [
	{ value: 1, label: 'One star' },
	{ value: 2, label: 'Two stars' },
];

describe('the Radix combobox', () => {
	test('lists each option by its label and submits its declared value', async () => {
		const onSubmit = vi.fn();
		const config = engine.validateForm({
			id: 'values',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{ $type: 'combobox', id: 'flavour', name: 'flavour', label: 'Flavour', options: stars },
						{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
					],
				},
			],
		});
		render(<FormRenderer engine={engine} config={config} onSubmit={onSubmit} />);

		await userEvent.click(screen.getByRole('combobox'));
		await userEvent.click(screen.getByRole('option', { name: 'Two stars' }));
		expect(screen.getByRole('combobox')).toHaveTextContent('Two stars');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ flavour: 2 });
	});
});
