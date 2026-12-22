import { cleanup, render, screen } from '@testing-library/react';
import { createRef, useLayoutEffect, type ReactNode } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { useFormContext } from '@/hooks';
import { createFormEngine } from '@schema-engine/forms';
import { SliderElementRegistration } from '@/components/schema-engine/forms/inputs/form-slider.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { Slider } from '@/components/ui/schema-engine/components/slider';
import { FormRenderer } from '@/components/internals/form-renderer';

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

/** Moves focus to the slider before the browser has painted the form, as a page that opens on an answer to edit does. */
function FocusVolumeAtOnce() {
	const { setFocus } = useFormContext();
	useLayoutEffect(() => setFocus('volume'), [setFocus]);
	return null;
}

function renderSlider(
	element: Record<string, unknown> = {},
	onSubmit = vi.fn(),
	children: ReactNode = <FocusVolume />,
	volume = 30,
) {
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
		<FormRenderer engine={engine} config={config} defaultValues={{ volume }} onSubmit={onSubmit}>
			{children}
		</FormRenderer>,
	);
	return onSubmit;
}

const slider = () => screen.getByRole('slider');
const thumb = () => document.querySelector<HTMLElement>('[data-slot="slider-thumb"]')!;

/** A rule the default value of 30 fails, so that a submission is refused. */
const atLeastFifty = { rules: [{ $type: 'min', value: 50, message: 'Too quiet' }] };

/**
 * Registers the tests of the slider field of a port.
 *
 * @remarks `saysReadOnly` is whether the library of the port lets a thumb carry `aria-readonly`.
 */
export function describeSlider(port: string, { saysReadOnly }: { saysReadOnly: boolean }): void {
	describe(`the ${port} slider`, () => {
		test('names its thumb by the field label and describes it by the field description', async () => {
			renderSlider({ description: 'How loud' });

			expect(await screen.findByRole('slider')).toHaveAccessibleName('Volume');
			expect(slider()).toHaveAccessibleDescription('How loud');
		});

		test('names its thumb by the field name without a label', async () => {
			renderSlider({ label: undefined });

			expect(await screen.findByRole('slider')).toHaveAccessibleName('volume');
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

			(await screen.findByRole('slider')).focus();
			await userEvent.keyboard('{ArrowRight}');
			await userEvent.click(screen.getByRole('button', { name: 'Send' }));

			await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
			expect(onSubmit.mock.calls[0]?.[0]).toEqual({ volume: 35 });
		});

		test('marks its thumb invalid, describes it by the error and focuses it when a submission is refused', async () => {
			const onSubmit = renderSlider(atLeastFifty);
			expect(await screen.findByRole('slider')).not.toHaveAttribute('aria-invalid', 'true');

			await userEvent.click(screen.getByRole('button', { name: 'Send' }));

			await expect.poll(() => document.activeElement).toBe(slider());
			expect(slider()).toHaveAttribute('aria-invalid', 'true');
			expect(slider()).toHaveAccessibleDescription('Too quiet');
			expect(onSubmit).not.toHaveBeenCalled();
		});

		test(`keeps its value while read-only, and ${saysReadOnly ? 'says so' : 'cannot say so'}`, async () => {
			renderSlider({ readOnly: true });

			(await screen.findByRole('slider')).focus();
			await userEvent.keyboard('{ArrowRight}');

			/* A Radix thumb is no input and says its value; a range input holds it. */
			expect(slider().getAttribute('aria-valuenow') ?? (slider() as HTMLInputElement).value).toBe('30');
			expect(slider().getAttribute('aria-readonly')).toBe(saysReadOnly ? 'true' : null);
		});

		test('takes focus on its thumb when the app moves focus to the field', async () => {
			renderSlider();
			await screen.findByRole('slider');

			await userEvent.click(screen.getByRole('button', { name: 'Focus volume' }));

			expect(slider()).toHaveFocus();
		});

		test('takes focus on its thumb with autoFocus', async () => {
			renderSlider({ autoFocus: true });

			await expect.poll(() => document.activeElement).toBe(await screen.findByRole('slider'));
		});

		test('takes the autoFocus as soon as its thumb is shown, without waiting for a frame', async () => {
			const frames = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0);
			onTestFinished(() => frames.mockRestore());

			renderSlider({ autoFocus: true });

			await expect.poll(() => document.activeElement).toBe(await screen.findByRole('slider'));
		});

		test('takes the focus the app asks for in the commit that shows the field', async () => {
			renderSlider({}, vi.fn(), <FocusVolumeAtOnce />);

			await expect.poll(() => document.activeElement).toBe(await screen.findByRole('slider'));
		});

		test('hands its thumb to an object ref and to a callback ref, and takes it back', async () => {
			const object = createRef<HTMLElement>();
			const callback = vi.fn();
			const { unmount } = render(
				<>
					<Slider label="Left" aria-label="Left" value={1} onChange={() => {}} ref={object} />
					<Slider label="Right" aria-label="Right" value={1} onChange={() => {}} ref={callback} />
				</>,
			);
			const [left, right] = await screen.findAllByRole('slider');

			expect(object.current).toBe(left);
			expect(callback.mock.calls).toEqual([[right]]);
			unmount();
			expect(object.current).toBeNull();
			expect(callback).toHaveBeenLastCalledWith(null);
		});

		test.each([
			[-10, 0],
			[0, 10],
		])('takes no value outside a range of %i to %i', async (min, max) => {
			const onSubmit = renderSlider({ min, max }, vi.fn(), undefined, 0);

			(await screen.findByRole('slider')).focus();
			await userEvent.keyboard(max === 0 ? '{ArrowRight}' : '{ArrowLeft}');
			await userEvent.click(screen.getByRole('button', { name: 'Send' }));

			await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
			expect(onSubmit.mock.calls[0]?.[0]).toEqual({ volume: 0 });
		});

		test.each([
			['horizontal', 0],
			['horizontal', 100],
			['vertical', 0],
			['vertical', 100],
		] as const)('keeps its %s thumb within the slider at %i', async (orientation, value) => {
			renderSlider({ orientation }, vi.fn(), undefined, value);
			await screen.findByRole('slider');
			const box = document.querySelector('[data-slot="slider"]')!.getBoundingClientRect();
			const { left, right, top, bottom } = thumb().getBoundingClientRect();

			expect(orientation === 'horizontal' ? left : top).toBeGreaterThanOrEqual(
				(orientation === 'horizontal' ? box.left : box.top) - 0.5,
			);
			expect(orientation === 'horizontal' ? right : bottom).toBeLessThanOrEqual(
				(orientation === 'horizontal' ? box.right : box.bottom) + 0.5,
			);
		});

		test('draws a ring around the thumb the keyboard has focused', async () => {
			renderSlider();
			await screen.findByRole('slider');
			const blurred = getComputedStyle(thumb()).boxShadow;

			await userEvent.tab();

			expect(slider()).toHaveFocus();
			await expect.poll(() => getComputedStyle(thumb()).boxShadow).not.toBe(blurred);
		});
	});
}
