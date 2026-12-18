import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { StoryContext } from '@storybook/react';

export const dirtyPathsPlay = async ({ canvasElement, step }: StoryContext<any>) => {
	const canvas = within(canvasElement);
	const dirtyPaths = async () => (await canvas.findByTestId('dirty-paths')).textContent;

	await step('A changed field is listed', async () => {
		const name = await canvas.findByRole('textbox', { name: /^Name/ });
		await userEvent.type(name, ' Lovelace');
		await waitFor(async () => expect(await dirtyPaths()).toBe('name'));
	});

	await step('Another changed field is listed beside it', async () => {
		await userEvent.type(canvas.getByRole('textbox', { name: /^Nickname/ }), 'Countess');
		await waitFor(async () => expect(await dirtyPaths()).toBe('name, nickname'));
	});

	await step('Putting a value back to its default drops it from the list', async () => {
		const name = canvas.getByRole('textbox', { name: /^Name/ });
		await userEvent.clear(name);
		await userEvent.type(name, 'Ada');
		await waitFor(async () => expect(await dirtyPaths()).toBe('nickname'));
	});

	await step('A reset empties the list', async () => {
		await userEvent.click(canvas.getByRole('button', { name: 'Reset form' }));
		await waitFor(async () => expect(await dirtyPaths()).toBe('none'));
	});
};

export const dirtyPathsPairPlay = async ({ canvasElement, step }: StoryContext<any>) => {
	const canvas = within(canvasElement);
	const first = within(await canvas.findByTestId('first-dirty-form'));
	const second = within(await canvas.findByTestId('second-dirty-form'));

	await step('Editing one form lists the field in its own readout only', async () => {
		await userEvent.type(first.getByRole('textbox', { name: /^Name/ }), ' Lovelace');
		await waitFor(() => expect(first.getByTestId('dirty-paths').textContent).toBe('name'));
		await expect(second.getByTestId('dirty-paths').textContent).toBe('none');
	});

	await step('Editing the other form does not change the first readout', async () => {
		await userEvent.type(second.getByRole('textbox', { name: /^Nickname/ }), 'Countess');
		await waitFor(() => expect(second.getByTestId('dirty-paths').textContent).toBe('nickname'));
		await expect(first.getByTestId('dirty-paths').textContent).toBe('name');
	});
};

export const dirtyPathsSameNamePlay = async ({ canvasElement, step }: StoryContext<any>) => {
	const canvas = within(canvasElement);
	const [first, second] = (await canvas.findAllByTestId('dirty-demo')).map((demo) => within(demo));
	if (!first || !second) throw new Error('Two forms are expected.');

	await step('Two forms with the same name keep separate readouts', async () => {
		await userEvent.type(first.getByRole('textbox', { name: /^Name/ }), ' Lovelace');
		await waitFor(() => expect(first.getByTestId('dirty-paths').textContent).toBe('name'));
		await expect(second.getByTestId('dirty-paths').textContent).toBe('none');
	});

	await step('Removing the first form leaves the readout of the second working', async () => {
		await userEvent.click(canvas.getByRole('button', { name: 'Remove first form' }));
		await waitFor(() => expect(canvas.getAllByTestId('dirty-demo')).toHaveLength(1));
		await userEvent.type(second.getByRole('textbox', { name: /^Nickname/ }), 'Countess');
		await waitFor(() => expect(second.getByTestId('dirty-paths').textContent).toBe('nickname'));
	});
};
