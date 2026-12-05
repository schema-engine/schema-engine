import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionLanesElement } from './action-lanes.script';

function resetDom(): void {
	document.body.innerHTML = '';
}

async function mountLanes(slowMs = 300, debounceMs = 30): Promise<ActionLanesElement> {
	const element = document.createElement('se-action-lanes') as ActionLanesElement;
	element.slowMs = slowMs;
	element.debounceMs = debounceMs;
	document.body.appendChild(element);
	await vi.waitFor(() => {
		expect(element.getAttribute('data-ready')).toBe('');
		expect(element.querySelector('[data-lanes-action="fire"]')).not.toBeNull();
	});
	return element;
}

const stateOf = (element: Element, lane: string, run: number) =>
	element.querySelector(`[data-lane="${lane}"] [data-run="${run}"]`)?.getAttribute('data-state');

describe('ActionLanesElement', () => {
	beforeEach(resetDom);
	afterEach(resetDom);

	it('shows the first debounced run aborted and the second starting after it settled', async () => {
		const element = await mountLanes();
		const fire = element.querySelector<HTMLButtonElement>('[data-lanes-action="fire"]')!;
		fire.click();
		await vi.waitFor(() => expect(stateOf(element, 'debounced', 1)).toBe('running'));
		fire.click();
		await vi.waitFor(() => expect(stateOf(element, 'debounced', 2)).toBe('running'));

		expect(stateOf(element, 'debounced', 1)).toBe('aborted');
		const events = Array.from(element.querySelectorAll('.action-lanes__events li'), (item) => item.textContent);
		const debounced = events.filter((text) => text?.startsWith('debounced'));
		expect(debounced).toEqual(['debounced run 1 running', 'debounced run 1 aborted', 'debounced run 2 running']);
	});

	it('keeps every run of the plain entry, one after the other', async () => {
		const element = await mountLanes(120);
		const fire = element.querySelector<HTMLButtonElement>('[data-lanes-action="fire"]')!;
		fire.click();
		await vi.waitFor(() => expect(stateOf(element, 'plain', 1)).toBe('running'));
		fire.click();
		await vi.waitFor(() => expect(stateOf(element, 'plain', 2)).toBe('waiting'));
		expect(stateOf(element, 'plain', 1)).toBe('running');
		await vi.waitFor(() => expect(stateOf(element, 'plain', 2)).toBe('done'), { timeout: 3000 });
		expect(stateOf(element, 'plain', 1)).toBe('done');
	});

	it('clears the lanes on reset', async () => {
		const element = await mountLanes();
		element.querySelector<HTMLButtonElement>('[data-lanes-action="fire"]')!.click();
		await vi.waitFor(() => expect(element.querySelectorAll('[data-run]').length).toBe(2));
		element.querySelector<HTMLButtonElement>('[data-lanes-action="reset"]')!.click();
		await vi.waitFor(() => expect(element.querySelectorAll('[data-run]').length).toBe(0));
	});
});
