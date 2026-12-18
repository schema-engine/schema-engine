import { expect, userEvent, waitFor } from 'storybook/test';
import { queryDeep } from '@/stories/shared/dom-utils.js';
import { getFieldControl, playFieldFocusAndType } from '@/stories/shared/play.js';
import { whenInteractive } from '@/stories/shared/storybook-ssr.js';

/** The debugger's derived section text, read when it is there. */
const derivedText = (root: ParentNode): string =>
	queryDeep(root, '[data-testid="form-debugger-derived"]')?.textContent ?? '';

const requestsText = (root: ParentNode): string =>
	queryDeep(root, '[data-testid="projection-requests"]')?.textContent ?? '';

const expectDerived = (root: ParentNode, text: string) =>
	waitFor(() => expect(derivedText(root)).toContain(text), { timeout: 5000 });

const expectRequests = (root: ParentNode, text: RegExp) => waitFor(() => expect(requestsText(root)).toMatch(text));

/** Types an age and a salary the form accepts, field by field, so the projection is asked for both. */
async function fillIn(root: HTMLElement, age: string, salary: string): Promise<void> {
	await playFieldFocusAndType(root, /your age/i, age);
	await playFieldFocusAndType(root, /yearly salary/i, salary);
}

export const derivedResultsPlay = whenInteractive(async ({ canvasElement }) => {
	await waitFor(() => expect(derivedText(canvasElement)).toContain('years-leftidle (absent)'));
	await expect(derivedText(canvasElement)).toContain('insured-sumidle (absent)');

	await playFieldFocusAndType(canvasElement, /your age/i, '45');
	await waitFor(() => expect(derivedText(canvasElement)).toContain('years-leftready'));
	await expect(derivedText(canvasElement)).toContain('insured-sumidle (absent)');

	await playFieldFocusAndType(canvasElement, /yearly salary/i, '40000');
	await waitFor(() => expect(derivedText(canvasElement)).toContain('insured-sumready'));
	await expect(derivedText(canvasElement)).not.toContain('400000');
	await waitFor(() => expect(derivedText(canvasElement)).toContain('projectionpending'));
	await waitFor(() => expect(derivedText(canvasElement)).toContain('projectionready'), { timeout: 5000 });
});

export const derivedInvalidInputPlay = whenInteractive(async ({ canvasElement }) => {
	await playFieldFocusAndType(canvasElement, /your age/i, '4a');
	await waitFor(() => expect(derivedText(canvasElement)).toContain('years-leftidle (invalid), inputMismatch at age'));
	await playFieldFocusAndType(canvasElement, /your age/i, '40');
	await waitFor(() => expect(derivedText(canvasElement)).toContain('years-leftready'));
});

export const derivedSlowPlay = whenInteractive(async ({ canvasElement }) => {
	await fillIn(canvasElement, '45', '40000');
	await expectDerived(canvasElement, 'projectionpending');
	await expectRequests(canvasElement, /Requests: 1, aborted: 0/);
	await expectDerived(canvasElement, 'projectionready');
});

export const derivedOvertakenPlay = whenInteractive(async ({ canvasElement }) => {
	await playFieldFocusAndType(canvasElement, /your age/i, '45');
	const salary = getFieldControl(canvasElement, /yearly salary/i);
	await userEvent.type(salary, '4');
	await expectDerived(canvasElement, 'projectionpending');
	await userEvent.type(salary, '0000');
	await expectRequests(canvasElement, /Requests: [2-9], aborted: [1-9]/);
	await expectDerived(canvasElement, 'projectionready');
});

export const derivedFailedPlay = whenInteractive(async ({ canvasElement }) => {
	await fillIn(canvasElement, '45', '40000');
	await expectDerived(canvasElement, 'projectionerror, derivationFailed');
});

export const derivedRefusedOriginPlay = whenInteractive(async ({ canvasElement }) => {
	await fillIn(canvasElement, '45', '40000');
	await expectDerived(canvasElement, 'projectionerror, originRefused');
	await expectRequests(canvasElement, /Requests: 0, aborted: 0/);
});

export const derivedCachedPlay = whenInteractive(async ({ canvasElement }) => {
	await fillIn(canvasElement, '45', '40000');
	await expectDerived(canvasElement, 'projectionready');
	await expectRequests(canvasElement, /Requests: 1, aborted: 0/);

	await playFieldFocusAndType(canvasElement, /yearly salary/i, '50000');
	await expectDerived(canvasElement, 'projectionready');
	await expectRequests(canvasElement, /Requests: 2, aborted: 0/);

	await playFieldFocusAndType(canvasElement, /yearly salary/i, '40000');
	await expectDerived(canvasElement, 'projectionready');
	await expect(derivedText(canvasElement)).not.toContain('projectionpending');
	await expectRequests(canvasElement, /Requests: 2, aborted: 0/);
});

const chartOf = (root: ParentNode) => queryDeep(root, 'figure[aria-label="Capital by year"]') as HTMLElement | null;

/** The bound figure whose label starts with `label`. */
const figureOf = (root: ParentNode, label: string): HTMLElement | undefined =>
	[...(root.querySelectorAll?.('p[data-status]') ?? [])].find((node) => node.textContent?.startsWith(label)) as
		HTMLElement | undefined;

const expectChart = (root: ParentNode, status: string, timeout = 3000) =>
	waitFor(() => expect(chartOf(root)?.dataset.status).toBe(status), { timeout });

export const boundPropsPlay = whenInteractive(async ({ canvasElement }) => {
	await expectChart(canvasElement, 'idle');
	await expect(chartOf(canvasElement)?.textContent).toContain('The projection appears');

	await fillIn(canvasElement, '45', '40000');
	await waitFor(() => expect(figureOf(canvasElement, 'Insured sum')?.textContent).toContain('400000'));
	await expectChart(canvasElement, 'pending');
	await expect(chartOf(canvasElement)?.getAttribute('aria-busy')).toBe('true');
	await expectDerived(canvasElement, 'projectionpending');

	await expectChart(canvasElement, 'ready', 5000);
	await expect(chartOf(canvasElement)?.hasAttribute('aria-busy')).toBe(false);
	await expect(chartOf(canvasElement)?.querySelectorAll('li')).toHaveLength(5);
	await expect(figureOf(canvasElement, 'Monthly pension')?.textContent).toContain('1667');
	await expectDerived(canvasElement, 'projectionready');
	await expect(derivedText(canvasElement)).not.toContain('1667');

	await userEvent.clear(getFieldControl(canvasElement, /yearly salary/i));
	await expectChart(canvasElement, 'idle');
});

export const boundFailedPlay = whenInteractive(async ({ canvasElement }) => {
	await fillIn(canvasElement, '45', '40000');
	await expectChart(canvasElement, 'error', 5000);
	await expect(figureOf(canvasElement, 'Monthly pension')?.dataset.status).toBe('error');
	await expectDerived(canvasElement, 'projectionerror, derivationFailed');
});
