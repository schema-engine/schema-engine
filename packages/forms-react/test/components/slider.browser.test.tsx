import { StrictMode } from 'react';
import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect, test } from 'vitest';
import { Slider } from '@/components/ui/schema-engine/components/slider';
import { describeSlider } from '../helpers/slider-acceptance';

describeSlider('Base UI', { saysReadOnly: false });

function SliderInPage({ hidden }: { hidden: boolean }) {
	return (
		<>
			<input aria-label="Name" />
			<div hidden={hidden}>
				<Slider label="Volume" aria-label="Volume" value={30} onChange={() => {}} autoFocus />
			</div>
		</>
	);
}

/**
 * Mounts a slider whose thumb stays hidden until `show` is called, several frames later.
 *
 * @remarks `StrictMode` is needed: without its second run of the effects, Base UI 1.8 never shows the thumb of a slider
 * that mounted in a hidden part of the page.
 */
async function renderHidden() {
	const { rerender } = render(<SliderInPage hidden />, { wrapper: StrictMode });
	for (let frame = 0; frame < 3; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
	expect(document.activeElement).toBe(document.body);
	return { show: () => rerender(<SliderInPage hidden={false} />) };
}

test('a Base UI slider whose thumb is shown late takes its autoFocus then', async () => {
	const { show } = await renderHidden();

	show();

	await expect.poll(() => document.activeElement).toBe(await screen.findByRole('slider'));
});

test('a Base UI slider whose thumb is shown late leaves the focus where the user has moved it', async () => {
	const { show } = await renderHidden();
	await userEvent.click(screen.getByRole('textbox', { name: 'Name' }));

	show();

	await screen.findByRole('slider');
	expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
});
