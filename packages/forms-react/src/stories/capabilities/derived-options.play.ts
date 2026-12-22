import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { StoryContext } from '@storybook/react';

/** The line under the form that lists each derivation with its status, which the story rewrites as results settle. */
const derivedLine = () => within(document.body).getByTestId('options-derived');

const expectDerived = (text: string) => waitFor(() => expect(derivedLine()).toHaveTextContent(text), { timeout: 8000 });

const requests = () => within(document.body).getByTestId('options-requests');

const expectRequests = (text: RegExp) => waitFor(() => expect(requests()).toHaveTextContent(text));

type Canvas = ReturnType<typeof within>;

const trigger = (canvas: Canvas, name: RegExp) => canvas.getByRole('combobox', { name });

/** A list that is closing is still in the page, where the accessibility check at the end of a play would read it. */
const listGone = () => waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull());

/** Chooses an option of a select by its label: opens the select, clicks the option of the open list. */
async function choose(canvas: Canvas, name: RegExp, option: string): Promise<void> {
	await userEvent.click(trigger(canvas, name));
	await userEvent.click(await within(document.body).findByRole('option', { name: option }));
	await listGone();
}

async function openSelect(canvas: Canvas, name: RegExp): Promise<HTMLElement> {
	const select = trigger(canvas, name);
	await userEvent.click(select);
	await waitFor(() => expect(select).toHaveAttribute('aria-expanded', 'true'));
	return select;
}

async function closeSelect(select: HTMLElement): Promise<void> {
	await userEvent.keyboard('{Escape}');
	await waitFor(() => expect(select).toHaveAttribute('aria-expanded', 'false'));
	await listGone();
}

const listedOptions = () =>
	within(document.body)
		.queryAllByRole('option')
		.map((option) => option.textContent?.trim() ?? '');

/** The labels of the options a select offers now: opens it, reads the list, closes it. */
async function optionsOf(canvas: Canvas, name: RegExp): Promise<string[]> {
	const select = await openSelect(canvas, name);
	const labels = listedOptions();
	await closeSelect(select);
	return labels;
}

/** Opens a select once and waits until it offers `labels`, so that only the read of the list repeats. */
async function expectOptions(canvas: Canvas, name: RegExp, labels: string[]): Promise<void> {
	const select = await openSelect(canvas, name);
	await waitFor(() => expect(listedOptions()).toEqual(labels), { timeout: 8000 });
	await closeSelect(select);
}

export async function breedOptionsFollowAnimalPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await expectDerived('breeds-of idle');
	await expect(await optionsOf(canvas, /breed/i)).toEqual([]);

	await choose(canvas, /animal/i, 'Dog');
	await expectDerived('breeds-of ready');
	await expect(await optionsOf(canvas, /breed/i)).toEqual(['Labrador', 'Pug']);

	await choose(canvas, /animal/i, 'Cat');
	await expect(await optionsOf(canvas, /breed/i)).toEqual(['Siamese', 'Persian']);
}

export async function breedWrittenPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await expectDerived('breeds-by-animal idle');
	await expect(await optionsOf(canvas, /breed/i)).toEqual([]);

	await choose(canvas, /animal/i, 'Dog');
	await expectDerived('breeds-by-animal ready');
	await expect(await optionsOf(canvas, /breed/i)).toEqual(['Labrador', 'Pug']);

	await choose(canvas, /animal/i, 'Cat');
	await expectOptions(canvas, /breed/i, ['Siamese', 'Persian']);
}

export async function breedKeptSelectionPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await choose(canvas, /animal/i, 'Dog');
	await choose(canvas, /breed/i, 'Pug');
	await expect(trigger(canvas, /breed/i)).toHaveTextContent('Pug');

	await choose(canvas, /animal/i, 'Cat');
	await expect(await optionsOf(canvas, /breed/i)).toEqual(['Siamese', 'Persian']);
	await expect(trigger(canvas, /breed/i)).not.toHaveTextContent('Pug');

	await userEvent.click(canvas.getByRole('button', { name: 'Save' }));
	await waitFor(() => expect(trigger(canvas, /breed/i)).toHaveAttribute('aria-invalid', 'true'));

	await choose(canvas, /breed/i, 'Persian');
	await expect(trigger(canvas, /breed/i)).toHaveTextContent('Persian');
	await waitFor(() => expect(trigger(canvas, /breed/i)).toHaveAttribute('aria-invalid', 'false'));
}

export async function breedPendingKeepsListPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await choose(canvas, /animal/i, 'Dog');
	await expectDerived('fetched-breeds pending');
	await expect(await optionsOf(canvas, /breed/i)).toEqual([]);
	await expectDerived('fetched-breeds ready');
	await expect(await optionsOf(canvas, /breed/i)).toEqual(['Labrador', 'Pug']);

	await choose(canvas, /animal/i, 'Cat');
	await expectDerived('fetched-breeds pending');
	await expect(await optionsOf(canvas, /breed/i)).toEqual(['Labrador', 'Pug']);
	await expectDerived('fetched-breeds ready');
	await expectOptions(canvas, /breed/i, ['Siamese', 'Persian']);
	await expectRequests(/Requests: 2, aborted: 0/);
}

export async function breedOvertakenPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await choose(canvas, /animal/i, 'Dog');
	await expectDerived('fetched-breeds pending');
	await choose(canvas, /animal/i, 'Cat');
	await expectRequests(/Requests: 2, aborted: 1/);
	await expectDerived('fetched-breeds ready');
	await expectOptions(canvas, /breed/i, ['Siamese', 'Persian']);
}

export async function breedServerFailedPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await choose(canvas, /animal/i, 'Dog');
	await expectDerived('fetched-breeds error derivationFailed');
	await expect(await optionsOf(canvas, /breed/i)).toEqual([]);
	await expect(derivedLine()).not.toHaveTextContent('Failed to fetch');
}

export async function professionRefreshPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await choose(canvas, /country/i, 'Netherlands');
	await choose(canvas, /list edition/i, '2025');
	await expectOptions(canvas, /profession/i, ['Baker', 'Tailor']);
	await choose(canvas, /profession/i, 'Tailor');
	await expect(trigger(canvas, /profession/i)).toHaveTextContent('Tailor');

	await choose(canvas, /list edition/i, '2026');
	await expectDerived('professions pending');
	await expect(await optionsOf(canvas, /profession/i)).toEqual(['Baker', 'Tailor']);
	await expectOptions(canvas, /profession/i, ['Baker', 'Developer']);
	await expect(trigger(canvas, /profession/i)).not.toHaveTextContent('Tailor');

	await userEvent.click(canvas.getByRole('button', { name: 'Save' }));
	await waitFor(() => expect(trigger(canvas, /profession/i)).toHaveAttribute('aria-invalid', 'true'));
	await choose(canvas, /profession/i, 'Developer');
	await waitFor(() => expect(trigger(canvas, /profession/i)).toHaveAttribute('aria-invalid', 'false'));
}

export async function professionRestoredPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await expectDerived('professions pending');
	await expect(trigger(canvas, /profession/i)).not.toHaveTextContent('Tailor');
	await expectDerived('professions ready');
	await waitFor(() => expect(trigger(canvas, /profession/i)).toHaveTextContent('Tailor'), { timeout: 8000 });
	await waitFor(() => expect(trigger(canvas, /languages/i)).toHaveTextContent('Dutch'), { timeout: 8000 });
	await expect(trigger(canvas, /languages/i)).toHaveTextContent('English');
}

export async function professionMultiplePlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await choose(canvas, /country/i, 'Germany');
	await expectOptions(canvas, /languages/i, ['German', 'English']);
	await userEvent.click(trigger(canvas, /languages/i));
	await userEvent.click(await within(document.body).findByRole('option', { name: 'German' }));
	await userEvent.click(await within(document.body).findByRole('option', { name: 'English' }));
	await userEvent.keyboard('{Escape}');
	await listGone();
	await waitFor(() => expect(trigger(canvas, /languages/i)).toHaveTextContent('German'));
	await expect(trigger(canvas, /languages/i)).toHaveTextContent('English');
}
