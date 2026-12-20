import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { StoryContext } from '@storybook/react';

/** The debugger's derived section, which the debugger portals into the document body, read again each time it is asked. */
const derivedSection = () => within(document.body).findByTestId('form-debugger-derived');

const expectDerived = (text: string) =>
	waitFor(async () => expect(await derivedSection()).toHaveTextContent(text), { timeout: 5000 });

const requests = () => within(document.body).getByTestId('projection-requests');

const expectRequests = (text: RegExp) => waitFor(() => expect(requests()).toHaveTextContent(text));

/** Types an age and a salary the form accepts, field by field, so the projection is asked for both. */
async function fillIn(canvas: ReturnType<typeof within>, age: string, salary: string): Promise<void> {
	await typeInto(canvas.getByLabelText(/your age/i), age);
	await typeInto(canvas.getByLabelText(/yearly salary/i), salary);
}

/** Replaces what a field holds, which an empty field passes through. */
async function replace(field: HTMLElement, text: string): Promise<void> {
	field.focus();
	await userEvent.clear(field);
	await userEvent.type(field, text, { skipClick: true });
}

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
	await expectDerived('projectionpending');
	await expectDerived('projectionready');
}

export async function derivedInvalidInputPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	const age = canvas.getByLabelText(/your age/i);
	await typeInto(age, '4a');
	await expectDerived('years-leftidle (invalid), inputMismatch at age');
	await userEvent.keyboard('{Backspace}{Backspace}40');
	await expectDerived('years-leftready');
}

export async function derivedSlowPlay({ canvasElement }: StoryContext): Promise<void> {
	await fillIn(within(canvasElement), '45', '40000');
	await expectDerived('projectionpending');
	await expectRequests(/Requests: 1, aborted: 0/);
	await expectDerived('projectionready');
}

export async function derivedOvertakenPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await typeInto(canvas.getByLabelText(/your age/i), '45');
	await typeInto(canvas.getByLabelText(/yearly salary/i), '4');
	await expectDerived('projectionpending');
	await typeInto(canvas.getByLabelText(/yearly salary/i), '0000');
	await expectRequests(/Requests: [2-9], aborted: [1-9]/);
	await expectDerived('projectionready');
}

export async function derivedFailedPlay({ canvasElement }: StoryContext): Promise<void> {
	await fillIn(within(canvasElement), '45', '40000');
	await expectDerived('projectionerror, derivationFailed');
}

export async function derivedRefusedOriginPlay({ canvasElement }: StoryContext): Promise<void> {
	await fillIn(within(canvasElement), '45', '40000');
	await expectDerived('projectionerror, originRefused');
	await expectRequests(/Requests: 0, aborted: 0/);
}

export async function derivedCachedPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	const salary = canvas.getByLabelText(/yearly salary/i);
	await fillIn(canvas, '45', '40000');
	await expectDerived('projectionready');
	await expectRequests(/Requests: 1, aborted: 0/);

	await replace(salary, '50000');
	await expectDerived('projectionready');
	await expectRequests(/Requests: 2, aborted: 0/);

	await replace(salary, '40000');
	await expectDerived('projectionready');
	await expect(await derivedSection()).not.toHaveTextContent('projectionpending');
	await expectRequests(/Requests: 2, aborted: 0/);
}

const chart = (canvas: ReturnType<typeof within>) => canvas.getByRole('figure', { name: 'Capital by year' });

export async function boundPropsPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await waitFor(() => expect(chart(canvas)).toHaveAttribute('data-status', 'idle'));
	await expect(chart(canvas)).toHaveTextContent('The projection appears');

	await typeInto(canvas.getByLabelText(/your age/i), '45');
	await typeInto(canvas.getByLabelText(/yearly salary/i), '40000');
	await waitFor(() => expect(canvas.getByText(/Insured sum/)).toHaveTextContent('400000'));
	await waitFor(() => expect(chart(canvas)).toHaveAttribute('data-status', 'pending'));
	await expect(chart(canvas)).toHaveAttribute('aria-busy', 'true');
	await expectDerived('projectionpending');

	await waitFor(() => expect(chart(canvas)).toHaveAttribute('data-status', 'ready'), { timeout: 5000 });
	await expect(chart(canvas)).not.toHaveAttribute('aria-busy');
	await expect(chart(canvas).querySelectorAll('li')).toHaveLength(5);
	await expect(canvas.getByText(/Monthly pension/)).toHaveTextContent('1667');
	await expectDerived('projectionready');
	await expect(await derivedSection()).not.toHaveTextContent('1667');

	await userEvent.clear(canvas.getByLabelText(/yearly salary/i));
	await waitFor(() => expect(chart(canvas)).toHaveAttribute('data-status', 'idle'));
}

export async function boundFailedPlay({ canvasElement }: StoryContext): Promise<void> {
	const canvas = within(canvasElement);
	await fillIn(canvas, '45', '40000');
	await waitFor(() => expect(chart(canvas)).toHaveAttribute('data-status', 'error'), { timeout: 5000 });
	await expect(canvas.getByText(/Monthly pension/)).toHaveAttribute('data-status', 'error');
	await expectDerived('projectionerror, derivationFailed');
}
