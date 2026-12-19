import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { StoryContext } from '@storybook/react';

/** Replaces what a field holds, without emptying it on the way, as a paste over its text does. */
async function replace(field: HTMLElement, text: string): Promise<void> {
	await userEvent.tripleClick(field);
	await userEvent.keyboard(text);
	await userEvent.tab();
}

export async function derivedDefaultPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	const field = (label: RegExp) => canvas.getByLabelText<HTMLInputElement>(label);
	const years = () => field(/years to work/i);
	const insured = () => field(/insured sum/i);
	/** A number field may group its digits, so they are compared without the grouping. */
	const digits = (input: HTMLInputElement) => input.value.replace(/\D/g, '');
	const expectPlan = (yearsValue: string, insuredValue: string, edited: string) =>
		waitFor(async () => {
			await expect(digits(years())).toBe(yearsValue);
			await expect(digits(insured())).toBe(insuredValue);
			await expect(canvas.getByTestId('edited-fields')).toHaveTextContent(`Edited: ${edited}`);
		});

	await expectPlan('20', '400000', 'nothing');
	await expect(insured()).toHaveAttribute('readonly');

	await replace(field(/your age/i), '35');
	await expectPlan('30', '600000', 'age');

	await replace(years(), '10');
	await expectPlan('10', '200000', 'age, years');

	await replace(field(/your age/i), '50');
	await expectPlan('10', '200000', 'age, years');

	await userEvent.click(canvas.getByRole('button', { name: 'Save' }));
	await waitFor(() => expect(canvas.getByTestId('saved-values')).toHaveTextContent('"years":10,"insured":200000'));

	await userEvent.click(canvas.getByRole('button', { name: 'Reset' }));
	await expectPlan('20', '400000', 'nothing');

	await replace(field(/your age/i), '40');
	await expectPlan('25', '500000', 'age');
}
