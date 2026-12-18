import { expect, test, vi } from 'vitest';
import { hostsOf, members, mount, single } from './lazy-pending.rows.support';

/**
 * A call in code made while the render-time hold of a field has not run. Stubbing `queueMicrotask` leaves the per-tag
 * flag of that hold set for the rest of the file, so each test here is the last of its page's holds: a file of its own.
 */
const withoutRenderHold = <T>(add: () => T): T => {
	const stub = vi.spyOn(globalThis, 'queueMicrotask').mockImplementation(() => undefined);
	try {
		return add();
	} finally {
		stub.mockRestore();
	}
};

test('a submit made in code holds a field even when the render-time hold has not run', async () => {
	const { root, form, runtime, release } = await mount(single([]));
	withoutRenderHold(() => form.container!.fieldArray('members').append('support'));
	expect(hostsOf(root)).toHaveLength(1);

	await expect(runtime().submit()).resolves.toBe('invalid');

	expect(form.container!.getSnapshot().errors['members.0']).toMatchObject({ type: 'loadPending' });
	release();
});

test('a Next made in code holds a field even when the render-time hold has not run', async () => {
	const { root, form, runtime, release } = await mount({
		id: 'sync-wizard',
		view: { $type: 'wizard' },
		steps: [
			{ id: 'first', title: 'First', elements: [members([])] },
			{ id: 'second', title: 'Second', elements: [{ $type: 'submit', label: 'Send' }] },
		],
	});
	withoutRenderHold(() => form.container!.fieldArray('members').append('support'));
	expect(hostsOf(root)).toHaveLength(1);

	await expect(runtime().next()).resolves.toBe('invalid');

	expect(runtime().getSnapshot().current).toBe('first');
	expect(form.container!.getSnapshot().errors['members.0']).toMatchObject({ type: 'loadPending' });
	release();
});
