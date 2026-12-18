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
