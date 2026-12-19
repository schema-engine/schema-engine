import { cleanup, render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { useFormContext } from '@/hooks';
import { createFormEngine } from '@schema-engine/forms';
import { SliderElementRegistration } from '@/components/schema-engine/forms/inputs/form-slider.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

/** The config alias resolves the form element to the shared one, so the Radix port's override stands in for it, as the catalog selects it. */
vi.mock(
	'@/components/schema-engine/forms/inputs/form-slider',
	async () => await import('../../../../registry/radix/overlays/forms/inputs/form-slider'),
);

const engine = createFormEngine({ elements: [SliderElementRegistration, SubmitButtonElementRegistration] });

/** Moves focus to the slider from code, as an application does. */
function FocusVolume() {
	const { setFocus } = useFormContext();
	return (
		<button type="button" onClick={() => setFocus('volume')}>
			Focus volume
		</button>
	);
}

function renderSlider(element: Record<string, unknown> = {}, onSubmit = vi.fn()) {
	const config = engine.validateForm({
		id: 'levels',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'slider', id: 'volume', name: 'volume', label: 'Volume', ...element },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});
	render(
		<FormRenderer engine={engine} config={config} defaultValues={{ volume: 30 }} onSubmit={onSubmit}>
			<FocusVolume />
		</FormRenderer>,
	);
	return onSubmit;
}

describe('the Radix slider', () => {
	test('names its thumb by the field label and describes it by the field description', () => {
		renderSlider({ description: 'How loud' });

		expect(screen.getByRole('slider')).toHaveAccessibleName('Volume');
		expect(screen.getByRole('slider')).toHaveAccessibleDescription('How loud');
	});

	test('names its thumb by the field name without a label', () => {
		renderSlider({ label: undefined });

		expect(screen.getByRole('slider')).toHaveAccessibleName('volume');
	});

	test("marks its root with a default data-slot the field's htmlAttributes override", () => {
		renderSlider();
		expect(document.querySelector('[data-slot="slider"]')).toBeInTheDocument();
		cleanup();

		renderSlider({ htmlAttributes: { 'data-slot': 'mine' } });

		expect(document.querySelector('[data-slot="mine"]')).toBeInTheDocument();
	});

	test('submits the value the keyboard sets', async () => {
		const onSubmit = renderSlider({ step: 5 });

		screen.getByRole('slider').focus();
		await userEvent.keyboard('{ArrowRight}');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ volume: 35 });
	});

	test('keeps its value while read-only', async () => {
		renderSlider({ readOnly: true });

		screen.getByRole('slider').focus();
		await userEvent.keyboard('{ArrowRight}');

		expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '30');
	});

	test('takes focus on its thumb when the app moves focus to the field', async () => {
		renderSlider();

		await userEvent.click(screen.getByRole('button', { name: 'Focus volume' }));

		expect(screen.getByRole('slider')).toHaveFocus();
	});
});
