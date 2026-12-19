const MAX_FRAMES = 30;

const pending = new WeakMap<ParentNode, number>();

/**
 * Moves focus to the container of a step once the renderer has drawn it, unless the user has gone elsewhere.
 *
 * @remarks
 * The runtime calls the host right after it moves, before the renderer has shown the new step, so this waits for the
 * step's `[data-se-step]` element inside `root`, for at most {@link MAX_FRAMES} animation frames. It then acts only when
 * focus is on the page body (the button the user pressed went away) or inside `root` but not already inside the step:
 * a move that app code or another form asks for must not pull focus from what the user is typing in, and a user who
 * clicked into the new step while it loaded keeps their field.
 *
 * While it holds focus the container is focusable (`tabindex="-1"`) and, with a title (`data-se-step-title`), a labelled
 * group, so a screen reader announces the step, and it draws no focus ring (an inline `outline`, so no stylesheet is needed). None of that is permanent: a permanent `tabindex` would make a press on any
 * text inside the step focus the whole step and blur the field the user was in, and a group per step would add a landmark to
 * every form. A window that loses focus fires `blur` while the step is still the active element, which is not a leave. The
 * view is scrolled to the step's top only when that top is off screen, with the page's own `scroll-behavior`. A later call
 * for the same `root` replaces a pending one, so quick moves land on the last step.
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
			const active = document.activeElement;
			const onPage = !active || active === document.body || (root.contains(active) && !step.contains(active));
			if (!onPage) return;
			const title = step.dataset.seStepTitle;
			const attributes: Record<string, string> = { tabindex: '-1' };
			if (title) Object.assign(attributes, { role: 'group', 'aria-label': title });
			for (const [name, value] of Object.entries(attributes)) step.setAttribute(name, value);
			step.style.outline = 'none';
			const onBlur = (): void => {
				if (document.activeElement === step) return;
				step.removeEventListener('blur', onBlur);
				Object.keys(attributes).forEach((name) => step.removeAttribute(name));
				step.style.removeProperty('outline');
			};
			step.addEventListener('blur', onBlur);
			step.focus({ preventScroll: true });
			const { top } = step.getBoundingClientRect();
			if (top < 0 || top > innerHeight) step.scrollIntoView({ block: 'start' });
			return;
		}
		if (++frames < MAX_FRAMES) pending.set(root, requestAnimationFrame(attempt));
	};
	pending.set(root, requestAnimationFrame(attempt));
}
