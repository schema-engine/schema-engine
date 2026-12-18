import { userEvent, waitFor, within } from 'storybook/test';

/**
 * Opens the popup of the button named `name` and leaves it open, so the accessibility check that runs after the play
 * reads the popup too.
 *
 * @remarks It waits for the popup's enter animation: the check reads colours, which a half faded popup does not have yet.
 */
export function openPopupPlay(name: RegExp) {
	return async ({ canvasElement }: { canvasElement: HTMLElement }): Promise<void> => {
		await userEvent.click(within(canvasElement).getByRole('button', { name }));
		const popup = await within(document.body).findByRole('dialog');
		await waitFor(() => Promise.all(popup.getAnimations().map((animation) => animation.finished)));
	};
}
