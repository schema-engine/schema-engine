import { expect, waitFor } from 'storybook/test';
import type { StoryContext } from 'storybook/internal/types';
import { whenInteractive } from '@/stories/shared/storybook-ssr.js';
import { queryDeep } from '@/stories/shared/dom-utils.js';
import { clickNamedButton, getFieldControl, playFieldFocusAndType } from '@/stories/shared/play.js';

async function expectDirtyPaths(root: ParentNode, paths: string): Promise<void> {
	await waitFor(async () => {
		await expect(queryDeep(root, '[data-testid="dirty-paths"]')?.textContent).toBe(paths);
	});
}

export const dirtyPathsPlay = whenInteractive(async ({ canvasElement, step }: StoryContext) => {
	await step('A changed field is listed', async () => {
		await waitFor(() => expect(queryDeep(canvasElement, 'rui-form')).toBeTruthy());
		await waitFor(() => getFieldControl(canvasElement, /^name/i));
		await playFieldFocusAndType(canvasElement, /^name/i, 'Ada Lovelace');
		await expectDirtyPaths(canvasElement, 'name');
	});

	await step('Another changed field is listed beside it', async () => {
		await playFieldFocusAndType(canvasElement, /^nickname/i, 'Countess');
		await expectDirtyPaths(canvasElement, 'name, nickname');
	});

	await step('Putting a value back to its default drops it from the list', async () => {
		await playFieldFocusAndType(canvasElement, /^name/i, 'Ada');
		await expectDirtyPaths(canvasElement, 'nickname');
	});

	await step('A reset empties the list', async () => {
		await clickNamedButton(canvasElement, /Reset form/i);
		await expectDirtyPaths(canvasElement, 'none');
	});
});

export const dirtyPathsPairPlay = whenInteractive(async ({ canvasElement, step }: StoryContext) => {
	await waitFor(() => expect(queryDeep(canvasElement, '[data-testid="second-dirty-form"] rui-form')).toBeTruthy());
	const first = queryDeep(canvasElement, '[data-testid="first-dirty-form"]') as HTMLElement;
	const second = queryDeep(canvasElement, '[data-testid="second-dirty-form"]') as HTMLElement;

	await step('Editing one form lists the field in its own readout only', async () => {
		await playFieldFocusAndType(first, /^name/i, 'Ada Lovelace');
		await expectDirtyPaths(first, 'name');
		await expectDirtyPaths(second, 'none');
	});

	await step('Editing the other form does not change the first readout', async () => {
		await playFieldFocusAndType(second, /^nickname/i, 'Countess');
		await expectDirtyPaths(second, 'nickname');
		await expectDirtyPaths(first, 'name');
	});
});

export const dirtyPathsSameNamePlay = whenInteractive(async ({ canvasElement, step }: StoryContext) => {
	await waitFor(() => expect(canvasElement.querySelectorAll('[data-testid="dirty-demo"] rui-form')).toHaveLength(2));
	const [first, second] = [...canvasElement.querySelectorAll('[data-testid="dirty-demo"]')] as HTMLElement[];
	if (!first || !second) throw new Error('Two forms are expected.');

	await step('Two forms with the same name keep separate readouts', async () => {
		await playFieldFocusAndType(first, /^name/i, 'Ada Lovelace');
		await expectDirtyPaths(first, 'name');
		await expectDirtyPaths(second, 'none');
	});

	await step('Removing the first form leaves the readout of the second working', async () => {
		first.remove();
		await playFieldFocusAndType(second, /^nickname/i, 'Countess');
		await expectDirtyPaths(second, 'nickname');
	});

	await step(
		'Moving the second form in the page, which disconnects and reconnects it, keeps its readout working',
		async () => {
			second.parentElement?.append(second);
			await playFieldFocusAndType(second, /^name/i, 'Ada Lovelace');
			await expectDirtyPaths(second, 'name, nickname');
		},
	);
});
