import { expect, userEvent, waitFor } from 'storybook/test';
import type { StoryContext } from 'storybook/internal/types';
import { whenInteractive } from '@/stories/shared/storybook-ssr.js';
import { queryDeep } from '@/stories/shared/dom-utils.js';
import { getFieldControl } from '@/stories/shared/play.js';

async function type(root: ParentNode, label: RegExp, value: string, clear = false): Promise<void> {
	await waitFor(() => {
		getFieldControl(root, label);
	});
	const input = getFieldControl(root, label);
	await userEvent.click(input);
	if (clear) await userEvent.clear(input);
	await userEvent.type(input, value, { delay: 30 });
}

async function expectDirtyPaths(root: ParentNode, paths: string): Promise<void> {
	await waitFor(async () => {
		await expect(queryDeep(root, '[data-testid="dirty-paths"]')?.textContent).toBe(paths);
	});
}

export const dirtyPathsPlay = whenInteractive(async ({ canvasElement, step }: StoryContext) => {
	await step('A changed field is listed', async () => {
		await type(canvasElement, /^name/i, ' Lovelace');
		await expectDirtyPaths(canvasElement, 'name');
	});

	await step('Another changed field is listed beside it', async () => {
		await type(canvasElement, /^nickname/i, 'Countess');
		await expectDirtyPaths(canvasElement, 'name, nickname');
	});

	await step('Putting a value back to its default drops it from the list', async () => {
		await type(canvasElement, /^name/i, 'Ada', true);
		await expectDirtyPaths(canvasElement, 'nickname');
	});

	await step('A reset empties the list', async () => {
		const reset = queryDeep(canvasElement, '[data-action="reset"]');
		if (!(reset instanceof HTMLElement)) throw new Error('Expected the reset button');
		await userEvent.click(reset);
		await expectDirtyPaths(canvasElement, 'none');
	});
});
