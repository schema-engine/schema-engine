import { onTestFinished } from 'vitest';

/**
 * Gives a closing popup an exit animation, so its options stay mounted and pressable after it has closed, as a themed
 * one does.
 */
export function keepClosedPopupsMounted() {
	const style = document.createElement('style');
	style.textContent =
		'@keyframes se-leave { to { opacity: 0.5 } } [data-state="closed"], [data-closed], [data-exiting] { animation: se-leave 5s; }';
	document.head.append(style);
	onTestFinished(() => style.remove());
}
