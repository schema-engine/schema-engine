import { render, screen, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, test } from 'vitest';
import { DatePicker } from '@/components/ui/schema-engine/components/date-picker';
import { DateRangePicker } from '@/components/ui/schema-engine/components/date-range-picker';

/** Every control of the popup that reaches past a side of the page, by its text or label. */
function outsideThePage(popup: HTMLElement): string[] {
	const width = document.documentElement.clientWidth;
	return [popup, ...popup.querySelectorAll<HTMLElement>('button, input, [role="grid"]')]
		.filter((element) => {
			const { left, right } = element.getBoundingClientRect();
			return left < 0 || right > width;
		})
		.map((element) => element.getAttribute('aria-label') ?? element.textContent ?? element.tagName);
}

/**
 * Every control of the popup the user cannot bring into the window, by scrolling the popup or the page.
 */
function outOfReach(popup: HTMLElement): string[] {
	return [...popup.querySelectorAll<HTMLElement>('button, input')]
		.filter((control) => {
			control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
			const { top, bottom, left, right } = control.getBoundingClientRect();
			return top < -1 || bottom > window.innerHeight + 1 || left < -1 || right > window.innerWidth + 1;
		})
		.map((control) => control.getAttribute('aria-label') ?? control.textContent ?? control.tagName);
}

/** A screen too short for the whole popup of a range, as a phone held sideways is. */
const SHORT_SCREENS = [
	[667, 375],
	[568, 320],
] as const;

const PICKERS = [
	['date', <DatePicker />, 'Pick a date'],
	['date range', <DateRangePicker />, 'Pick a date range'],
] as const;

/**
 * Registers the tests that the popups of the date pickers of a port stay on a narrow or short page, where all they
 * hold can still be reached, and work from the keyboard there.
 */
export function describeDateRangePopup(port: string): void {
	describe(`the ${port} date range popup on a narrow page`, () => {
		afterEach(() => {
			document.documentElement.removeAttribute('dir');
		});

		test.each([
			['ltr', 320],
			['rtl', 320],
			['ltr', 800],
			['rtl', 800],
		] as const)('stays on the page, %s at %ipx', async (dir, width) => {
			await page.viewport(width, 700);
			document.documentElement.dir = dir;
			render(<DateRangePicker />);

			screen.getByRole('button', { name: 'Pick a date range' }).focus();
			await userEvent.keyboard('{Enter}');
			const popup = await screen.findByRole('dialog');

			await expect.poll(() => outsideThePage(popup)).toEqual([]);
			expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
			expect(within(popup).getAllByRole('grid')).toHaveLength(1);
		});

		test.each(
			PICKERS.flatMap(([name, picker, label]) =>
				SHORT_SCREENS.flatMap(([width, height]) =>
					(['top', 'bottom'] as const).map((edge) => [name, width, height, edge, picker, label] as const),
				),
			),
		)(
			'keeps all of the %s popup in reach at %ix%i, opened at the %s',
			async (_, width, height, edge, picker, label) => {
				await page.viewport(width, height);
				render(
					<div
						style={{
							display: 'flex',
							flexDirection: 'column',
							justifyContent: edge === 'top' ? 'flex-start' : 'flex-end',
							height: 'calc(100vh - 16px)',
						}}
					>
						{picker}
					</div>,
				);

				screen.getByRole('button', { name: label }).focus();
				await userEvent.keyboard('{Enter}');
				const popup = await screen.findByRole('dialog');

				await expect
					.poll(() => {
						const { top, bottom } = popup.getBoundingClientRect();
						return top >= 0 && bottom <= window.innerHeight;
					})
					.toBe(true);
				expect(outOfReach(popup)).toEqual([]);
			},
		);

		test('takes the focus when opened by keyboard and gives it back on Escape', async () => {
			await page.viewport(320, 700);
			render(<DateRangePicker />);
			const trigger = screen.getByRole('button', { name: 'Pick a date range' });

			trigger.focus();
			await userEvent.keyboard('{Enter}');
			const popup = await screen.findByRole('dialog');
			await expect.poll(() => popup.contains(document.activeElement)).toBe(true);
			await userEvent.keyboard('{Escape}');

			await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
			await expect.poll(() => document.activeElement).toBe(trigger);
		});
	});
}
