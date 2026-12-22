import { render, screen, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, test } from 'vitest';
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
 * Registers the tests that the popup of the date range picker of a port stays on a narrow page, where its two
 * months do not fit side by side, and still works from the keyboard there.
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
