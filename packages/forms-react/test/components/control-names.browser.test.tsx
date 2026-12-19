import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { ComboboxElementRegistration } from '@/components/schema-engine/forms/inputs/form-combobox.registration';
import { SliderElementRegistration } from '@/components/schema-engine/forms/inputs/form-slider.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

/** A slider's thumb comes from the app's `ui` slider, so the real Base UI slider the Storybook project uses stands in for the stub. */
vi.mock('@/components/ui/slider', () => import('../../.storybook/ui/slider'));

const engine = createFormEngine({ elements: [ComboboxElementRegistration, SliderElementRegistration] });

const options = [
	{ value: 'a', label: 'Alpha' },
	{ value: 'b', label: 'Beta' },
];

function renderElement(element: Record<string, unknown>) {
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'names',
				steps: [{ id: 'main', title: 'Main', elements: [element] }],
			})}
		/>,
	);
}

describe('control names', () => {
	test.each([
		['single', false],
		['multiple', true],
	])("the button of a %s combobox is named by the field label, in the app's language", (_, multiple) => {
		renderElement({ $type: 'combobox', id: 'pick', name: 'pick', label: 'Auswahl', options, multiple });

		expect(screen.getByRole('button', { name: 'Auswahl' })).toHaveAttribute('aria-haspopup', 'listbox');
	});

	test.each([
		['its field label', { label: 'Volume' }, 'Volume'],
		['its field name, without a label', {}, 'volume'],
	])('the thumb of a slider is labelled by %s', (_, props, name) => {
		renderElement({ $type: 'slider', id: 'volume', name: 'volume', ...props });

		const thumb = document.querySelector('input[type="range"]');
		const label = document.getElementById(thumb?.getAttribute('aria-labelledby') ?? '');

		expect(label).toHaveTextContent(name);
	});

	test('the remove button of a chip deselects its option, whose value differs from its label', async () => {
		renderElement({ $type: 'combobox', id: 'pick', name: 'pick', label: 'Pick', options, multiple: true });
		await userEvent.click(screen.getByRole('button', { name: 'Pick' }));
		await userEvent.click(await screen.findByRole('option', { name: 'Beta' }));
		await userEvent.keyboard('{Escape}');

		await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

		await expect.poll(() => screen.queryByRole('button', { name: 'Remove' })).toBeNull();
	});
});
