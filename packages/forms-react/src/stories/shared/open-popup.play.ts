import { userEvent, waitFor, within } from 'storybook/test';

/**
 * Opens the popup of the button named `name` and leaves it open, so the accessibility check that runs after the play
 * reads the popup too.
 */
export function openPopupPlay(name: RegExp) {
	return async ({ canvasElement }: { canvasElement: HTMLElement }): Promise<void> => {
		await userEvent.click(within(canvasElement).getByRole('button', { name }));
		await shown(await within(document.body).findByRole('dialog'));
	};
}

/** Waits for the enter animation of `popup`: the accessibility check reads colours, which a half faded popup does not have yet. */
async function shown(popup: HTMLElement): Promise<void> {
	await waitFor(() => Promise.all(popup.getAnimations({ subtree: true }).map((animation) => animation.finished)));
}

/** As {@link openPopupPlay}, for a button that opens a list of options. */
export function openListPlay(role: 'button' | 'combobox', name: RegExp) {
	return async ({ canvasElement }: { canvasElement: HTMLElement }): Promise<void> => {
		await userEvent.click(within(canvasElement).getByRole(role, { name }));
		const list = await within(document.body).findByRole('listbox');
		await shown(list.closest<HTMLElement>('[data-open]') ?? list);
	};
}
