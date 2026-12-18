import { expect, waitFor } from 'storybook/test';
import { queryDeep } from '@/stories/shared/dom-utils.js';
import { playFieldFocusAndType } from '@/stories/shared/play.js';
import { whenInteractive } from '@/stories/shared/storybook-ssr.js';

/** The debugger's derived section text, read when it is there. */
const derivedText = (root: ParentNode): string =>
	queryDeep(root, '[data-testid="form-debugger-derived"]')?.textContent ?? '';

export const derivedResultsPlay = whenInteractive(async ({ canvasElement }) => {
	await waitFor(() => expect(derivedText(canvasElement)).toContain('years-leftidle (absent)'));
	await expect(derivedText(canvasElement)).toContain('insured-sumidle (absent)');

	await playFieldFocusAndType(canvasElement, /your age/i, '45');
	await waitFor(() => expect(derivedText(canvasElement)).toContain('years-leftready'));
	await expect(derivedText(canvasElement)).toContain('insured-sumidle (absent)');

	await playFieldFocusAndType(canvasElement, /yearly salary/i, '40000');
	await waitFor(() => expect(derivedText(canvasElement)).toContain('insured-sumready'));
	await expect(derivedText(canvasElement)).not.toContain('400000');
});

export const derivedInvalidInputPlay = whenInteractive(async ({ canvasElement }) => {
	await playFieldFocusAndType(canvasElement, /your age/i, '4a');
	await waitFor(() => expect(derivedText(canvasElement)).toContain('years-leftidle (invalid), inputMismatch at age'));
	await playFieldFocusAndType(canvasElement, /your age/i, '40');
	await waitFor(() => expect(derivedText(canvasElement)).toContain('years-leftready'));
});
