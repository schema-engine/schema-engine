const MAX_FRAMES = 30;

const pending = new WeakMap<ParentNode, number>();

/**
 * Moves focus to the container of a step once the renderer has drawn it.
 *
 * @remarks
 * The runtime calls the host right after it moves, before the renderer has shown the new step, so this waits for the
 * step's `[data-se-step]` element inside `root`, for at most {@link MAX_FRAMES} animation frames, and focuses it. While it
 * holds focus the container is focusable (`tabindex="-1"`) and, when the step has a title (`data-se-step-title`), a labelled
 * group, so a screen reader announces the step. None of that is permanent: a permanent `tabindex` would make a press on any
 * text inside the step focus the whole step and blur the field the user was in, and a group per step would add a landmark to
 * every form. A later call for the same `root` replaces a pending one, so quick moves land on the last step.
 */
export function focusStep(root: ParentNode | null, stepId: string): void {
	if (!root) return;
	const earlier = pending.get(root);
	if (earlier !== undefined) cancelAnimationFrame(earlier);
	let frames = 0;
	const attempt = (): void => {
		pending.delete(root);
		const step = root.querySelector<HTMLElement>(`[data-se-step="${CSS.escape(stepId)}"]`);
		if (step && !step.hidden) {
			const title = step.dataset.seStepTitle;
			const attributes: Record<string, string> = { tabindex: '-1' };
			if (title) Object.assign(attributes, { role: 'group', 'aria-label': title });
			for (const [name, value] of Object.entries(attributes)) step.setAttribute(name, value);
			step.addEventListener('blur', () => Object.keys(attributes).forEach((name) => step.removeAttribute(name)), {
				once: true,
			});
			step.focus();
			return;
		}
		if (++frames < MAX_FRAMES) pending.set(root, requestAnimationFrame(attempt));
	};
	pending.set(root, requestAnimationFrame(attempt));
}
