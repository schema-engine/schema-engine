import { expect, userEvent, waitFor } from 'storybook/test';
import { queryAllDeep, queryDeep } from '@/stories/shared/dom-utils.js';
import { playSelectOption } from '@/stories/shared/play.js';
import { whenInteractive } from '@/stories/shared/storybook-ssr.js';

/** The debugger's derived section text, read when it is there. */
const derivedText = (root: ParentNode): string =>
	queryDeep(root, '[data-testid="form-debugger-derived"]')?.textContent ?? '';

const requestsText = (root: ParentNode): string =>
	queryDeep(root, '[data-testid="options-requests"]')?.textContent ?? '';

const expectDerived = (root: ParentNode, text: string) =>
	waitFor(() => expect(derivedText(root)).toContain(text), { timeout: 8000 });

const expectRequests = (root: ParentNode, text: RegExp) => waitFor(() => expect(requestsText(root)).toMatch(text));

/** The field whose label starts with `label`. */
const fieldOf = (root: ParentNode, label: string): Element | undefined =>
	queryAllDeep(root, 'se-field').find((field) =>
		field.querySelector('.rui-label')?.textContent?.trim().toLowerCase().startsWith(label),
	);

/** The labels of the options a select offers now, which the select keeps in its list whether it is open or not. */
const optionsOf = (root: ParentNode, label: string): string[] =>
	[...(fieldOf(root, label)?.querySelectorAll('[role="option"]') ?? [])].map(
		(option) => option.textContent?.trim() ?? '',
	);

const expectOptions = (root: ParentNode, label: string, labels: string[]) =>
	waitFor(() => expect(optionsOf(root, label)).toEqual(labels), { timeout: 8000 });

/** What a select shows as chosen. */
const shown = (root: ParentNode, label: string): string =>
	fieldOf(root, label)?.querySelector('[data-select-value]')?.textContent?.trim() ?? '';

const control = (root: ParentNode, label: string) => fieldOf(root, label)?.querySelector('[data-select-trigger]');

const choose = (root: ParentNode, label: string, option: string) =>
	playSelectOption(root, new RegExp(label, 'i'), option);

const save = (root: ParentNode) =>
	userEvent.click(queryAllDeep(root, 'button').find((button) => button.textContent?.trim() === 'Save')!);

export const breedOptionsFollowAnimalPlay = whenInteractive(async ({ canvasElement }) => {
	await expectDerived(canvasElement, 'breeds-ofidle (absent)');
	await expect(optionsOf(canvasElement, 'breed')).toEqual([]);

	await choose(canvasElement, 'animal', 'Dog');
	await expectDerived(canvasElement, 'breeds-ofready');
	await expectOptions(canvasElement, 'breed', ['Labrador', 'Pug']);

	await choose(canvasElement, 'animal', 'Cat');
	await expectOptions(canvasElement, 'breed', ['Siamese', 'Persian']);
});

export const breedWrittenPlay = whenInteractive(async ({ canvasElement }) => {
	await expectDerived(canvasElement, 'breeds-by-animalidle (absent)');
	await expect(optionsOf(canvasElement, 'breed')).toEqual([]);

	await choose(canvasElement, 'animal', 'Dog');
	await expectDerived(canvasElement, 'breeds-by-animalready');
	await expectOptions(canvasElement, 'breed', ['Labrador', 'Pug']);

	await choose(canvasElement, 'animal', 'Cat');
	await expectOptions(canvasElement, 'breed', ['Siamese', 'Persian']);
});

export const breedKeptSelectionPlay = whenInteractive(async ({ canvasElement }) => {
	await choose(canvasElement, 'animal', 'Dog');
	await choose(canvasElement, 'breed', 'Pug');
	await waitFor(() => expect(shown(canvasElement, 'breed')).toBe('Pug'));

	await choose(canvasElement, 'animal', 'Cat');
	await expectOptions(canvasElement, 'breed', ['Siamese', 'Persian']);
	await waitFor(() => expect(shown(canvasElement, 'breed')).not.toContain('Pug'));

	await save(canvasElement);
	await waitFor(() => expect(control(canvasElement, 'breed')?.getAttribute('aria-invalid')).toBe('true'));

	await choose(canvasElement, 'breed', 'Persian');
	await waitFor(() => expect(shown(canvasElement, 'breed')).toBe('Persian'));
	await waitFor(() => expect(control(canvasElement, 'breed')?.getAttribute('aria-invalid')).toBe('false'));
});

export const breedPendingKeepsListPlay = whenInteractive(async ({ canvasElement }) => {
	await choose(canvasElement, 'animal', 'Dog');
	await expectDerived(canvasElement, 'fetched-breedspending');
	await expect(optionsOf(canvasElement, 'breed')).toEqual([]);
	await expectDerived(canvasElement, 'fetched-breedsready');
	await expectOptions(canvasElement, 'breed', ['Labrador', 'Pug']);

	await choose(canvasElement, 'animal', 'Cat');
	await expectDerived(canvasElement, 'fetched-breedspending');
	await expect(optionsOf(canvasElement, 'breed')).toEqual(['Labrador', 'Pug']);
	await expectDerived(canvasElement, 'fetched-breedsready');
	await expectOptions(canvasElement, 'breed', ['Siamese', 'Persian']);
	await expectRequests(canvasElement, /Requests: 2, aborted: 0/);
});

export const breedOvertakenPlay = whenInteractive(async ({ canvasElement }) => {
	await choose(canvasElement, 'animal', 'Dog');
	await expectDerived(canvasElement, 'fetched-breedspending');
	await choose(canvasElement, 'animal', 'Cat');
	await expectRequests(canvasElement, /Requests: 2, aborted: 1/);
	await expectDerived(canvasElement, 'fetched-breedsready');
	await expectOptions(canvasElement, 'breed', ['Siamese', 'Persian']);
});

export const breedServerFailedPlay = whenInteractive(async ({ canvasElement }) => {
	await choose(canvasElement, 'animal', 'Dog');
	await expectDerived(canvasElement, 'fetched-breedserror, derivationFailed');
	await expect(optionsOf(canvasElement, 'breed')).toEqual([]);
	await expect(derivedText(canvasElement)).not.toContain('Failed to fetch');
});

export const professionRefreshPlay = whenInteractive(async ({ canvasElement }) => {
	await choose(canvasElement, 'country', 'Netherlands');
	await choose(canvasElement, 'list edition', '2025');
	await expectOptions(canvasElement, 'profession', ['Baker', 'Tailor']);
	await choose(canvasElement, 'profession', 'Tailor');
	await waitFor(() => expect(shown(canvasElement, 'profession')).toBe('Tailor'));

	await choose(canvasElement, 'list edition', '2026');
	await expectDerived(canvasElement, 'professionspending');
	await expect(optionsOf(canvasElement, 'profession')).toEqual(['Baker', 'Tailor']);
	await expectOptions(canvasElement, 'profession', ['Baker', 'Developer']);
	await waitFor(() => expect(shown(canvasElement, 'profession')).not.toContain('Tailor'));

	await save(canvasElement);
	await waitFor(() => expect(control(canvasElement, 'profession')?.getAttribute('aria-invalid')).toBe('true'));
	await choose(canvasElement, 'profession', 'Developer');
	await waitFor(() => expect(control(canvasElement, 'profession')?.getAttribute('aria-invalid')).toBe('false'));
});

export const professionRestoredPlay = whenInteractive(async ({ canvasElement }) => {
	await expectDerived(canvasElement, 'professionspending');
	await expect(shown(canvasElement, 'profession')).not.toContain('Tailor');
	await expectDerived(canvasElement, 'professionsready');
	await waitFor(() => expect(shown(canvasElement, 'profession')).toBe('Tailor'), { timeout: 8000 });
	await waitFor(() => expect(shown(canvasElement, 'languages')).toContain('Dutch'), { timeout: 8000 });
	await expect(shown(canvasElement, 'languages')).toContain('English');
});

export const professionMultiplePlay = whenInteractive(async ({ canvasElement }) => {
	await choose(canvasElement, 'country', 'Germany');
	await expectOptions(canvasElement, 'languages', ['German', 'English']);
	await choose(canvasElement, 'languages', 'German');
	await choose(canvasElement, 'languages', 'English');
	await waitFor(() => expect(shown(canvasElement, 'languages')).toContain('German'));
	await expect(shown(canvasElement, 'languages')).toContain('English');
});
