import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { StoryContext } from '@storybook/react';

/** The debugger's derived section, which the debugger portals into the document body, read again each time it is asked. */
const derivedSection = () => within(document.body).findByTestId('form-debugger-derived');

const expectDerived = (text: string) => waitFor(async () => expect(await derivedSection()).toHaveTextContent(text));

/**
 * Types into a field without clicking it.
 *
 * @remarks The debugger closes when a mouse press lands outside it, so the play focuses the field and types, and the
 * panel stays open to be read.
 */
async function typeInto(field: HTMLElement, text: string): Promise<void> {
	field.focus();
	await userEvent.type(field, text, { skipClick: true });
}

export async function derivedResultsPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await expectDerived('years-leftidle (absent)');
	await expectDerived('insured-sumidle (absent)');

	await typeInto(canvas.getByLabelText(/your age/i), '45');
	await expectDerived('years-leftready');
	await expectDerived('insured-sumidle (absent)');

	await typeInto(canvas.getByLabelText(/yearly salary/i), '40000');
	await expectDerived('insured-sumready');
	await expect(await derivedSection()).not.toHaveTextContent('400000');
}

export async function derivedInvalidInputPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	const age = canvas.getByLabelText(/your age/i);
	await typeInto(age, '4a');
	await expectDerived('years-leftidle (invalid), inputMismatch at age');
	await userEvent.keyboard('{Backspace}{Backspace}40');
	await expectDerived('years-leftready');
}
