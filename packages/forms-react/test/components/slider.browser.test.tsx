import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { SliderElementRegistration } from '@/components/schema-engine/forms/inputs/form-slider.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

const engine = createFormEngine({ elements: [SliderElementRegistration] });

function renderSlider(element: Record<string, unknown> = {}) {
	const config = engine.validateForm({
		id: 'levels',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ $type: 'slider', id: 'volume', name: 'volume', label: 'Volume', ...element }],
			},
		],
	});
	render(<FormRenderer engine={engine} config={config} />);
}

const thumb = () => document.querySelector<HTMLElement>('[data-slot="slider-thumb"]')!;

describe('the Base UI slider', () => {
	test('draws a ring around the thumb the keyboard has focused', async () => {
		renderSlider();
		await screen.findByRole('slider');
		const blurred = getComputedStyle(thumb()).boxShadow;

		await userEvent.tab();

		expect(screen.getByRole('slider')).toHaveFocus();
		await expect.poll(() => getComputedStyle(thumb()).boxShadow).not.toBe(blurred);
	});

	test('takes the focus on its thumb with autoFocus', async () => {
		renderSlider({ autoFocus: true });

		await expect.poll(() => document.activeElement).toBe(await screen.findByRole('slider'));
	});
});
