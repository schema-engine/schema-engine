import type { FormFieldElement } from '../elements/form-field.js';

/**
 * Set on a host while its widget's module is missing.
 *
 * @remarks
 * It is outside the `data-se-*` names on purpose: an appearance axis writes `data-se-<axis>`, so a renderer attribute
 * in that namespace would be an axis name the engine must refuse, and a theme that already names an axis `load-failed`
 * would stop building.
 */
export const LOAD_FAILED_ATTRIBUTE = 'data-load-failed';

/** The callbacks waiting for each tag to be defined, so a tag that never is retains only what still waits. */
const upgradeWaiters = new Map<string, Set<() => void>>();

/**
 * Runs `callback` once `tag` is defined, and returns the function that cancels the wait.
 *
 * @remarks One `whenDefined` per tag serves every waiter, and cancelling drops the callback, so a hold that is released
 * while its tag never defines leaves nothing of its nodes behind.
 */
function whenUpgraded(tag: string, callback: () => void): () => void {
	let waiters = upgradeWaiters.get(tag);
	if (!waiters) {
		const created = new Set<() => void>();
		waiters = created;
		upgradeWaiters.set(tag, created);
		void customElements.whenDefined(tag).then(() => {
			upgradeWaiters.delete(tag);
			for (const waiting of created) waiting();
		});
	}
	const set = waiters;
	set.add(callback);
	return () => {
		set.delete(callback);
	};
}

/**
 * How many callbacks wait for `tag` to be defined.
 *
 * @remarks Exists for the test that holds a released hold to leaving none behind.
 */
export function waitersForUpgrade(tag: string): number {
	return upgradeWaiters.get(tag)?.size ?? 0;
}

/**
 * Puts the host of a widget that is not defined yet into a state a visitor can find, and returns the function that takes
 * it back.
 *
 * @remarks
 * The host's field is made read-only, so the control a server printed inside it stays focusable and readable but takes
 * no input that the form would never read. A Radiant UI element inside it that has a `readOnly` of its own, as the slider has, is
 * made read-only too, when the page defines it if it has not yet, because it takes a drag or an arrow key the field's
 * guard does not cancel, and is given back its own value only if the widget left the hold's. The choice, text and file controls need no such step: the field's guard cancels their
 * clicks, keys and edits, and what a Radiant UI combobox, select, radio or checkbox group shows when picked does not
 * reach the form, which hears only the host: the widget, once defined, takes it as the visitor's change. That control is what assistive technology meets, read-only, invalid and
 * described by the field's error, so the host carries no `aria-disabled`: on a host with no role it is ignored.
 *
 * A host that is still empty, as one the client rendered, has nothing to focus, so it becomes the field's control:
 * focusable (`tabindex`, `role="group"`), announced as unavailable (`aria-disabled`, which a group supports) and
 * named and described by the field as any control is, so the focus the form moves to the field after a refused
 * submit lands on it. `aria-invalid` is not set on it, as a group does not support it. The `data-rui-control` marker it
 * is given is left to the widget once the host is defined, which sets that marker itself. The package carries no text
 * of its own: what is said about it is the `loadPending` or `loadFailed` issue the form holds for the field, worded by
 * the app's `formatIssue`.
 */
export function holdUnavailable(host: HTMLElement): () => void {
	const undo: (() => void)[] = [];
	const set = (name: string, value: string, keepOnceDefined = false): void => {
		const before = host.getAttribute(name);
		host.setAttribute(name, value);
		undo.push(() => {
			if (host.getAttribute(name) !== value) return;
			if (keepOnceDefined && customElements.get(host.localName) !== undefined) return;
			if (before === null) host.removeAttribute(name);
			else host.setAttribute(name, before);
		});
	};
	const field = host.closest<FormFieldElement>('se-field');
	if (host.firstElementChild === null) {
		set('data-rui-control', '', true);
		set('aria-disabled', 'true');
		set('tabindex', '0');
		set('role', 'group');
	}
	if (field && !field.readOnly) {
		field.readOnly = true;
		undo.push(() => {
			field.readOnly = false;
		});
	}
	const lock = (inner: HTMLElement & { readOnly?: unknown }): void => {
		if (inner.readOnly !== false) return;
		inner.readOnly = true;
		undo.push(() => {
			if (inner.readOnly === true) inner.readOnly = false;
		});
	};
	for (const inner of host.querySelectorAll<HTMLElement>('*')) {
		if (!inner.localName.includes('-')) continue;
		if (customElements.get(inner.localName) === undefined) {
			undo.push(whenUpgraded(inner.localName, () => lock(inner)));
		} else lock(inner);
	}
	return () => undo.toReversed().forEach((restore) => restore());
}

/** Draws the host of a widget whose module failed to load as unavailable (`hosts.css`), and returns the function that takes it back. */
export function markLoadFailed(host: HTMLElement): () => void {
	host.setAttribute(LOAD_FAILED_ATTRIBUTE, '');
	return () => host.removeAttribute(LOAD_FAILED_ATTRIBUTE);
}
