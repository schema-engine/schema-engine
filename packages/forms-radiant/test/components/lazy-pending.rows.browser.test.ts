import { expect, test } from 'vitest';
import { fieldOf, press } from './lazy-failure.support';
import { hostsOf, members, mount, single } from './lazy-pending.rows.support';

/**
 * Lazy fields that live in the rows of an array, whose paths move with the rows and which a render adds after the form
 * bound. The chunk never arrives, so every test releases it into a failure.
 */
test('rows a client render makes from default values are held, with no interaction at all', async () => {
	const { root, form, release } = await mount(single(['support', 'support']));
	await expect.poll(() => hostsOf(root).length).toBe(2);
	await new Promise((resolve) => setTimeout(resolve, 0));

	expect(hostsOf(root).map((host) => fieldOf(host).readOnly)).toEqual([true, true]);
	await expect(form.container!.checkValidity()).resolves.toBe(false);
	release();
});

test('removing the first row leaves the second row held, where the engine moved its fact', async () => {
	const { root, form, release } = await mount(single([]));
	form.container!.fieldArray('members').append('support');
	form.container!.fieldArray('members').append('support');
	await expect.poll(() => hostsOf(root).length).toBe(2);
	press(root);
	await expect(form.container!.validate(['members.1'])).resolves.toMatchObject({ outcome: 'invalid' });

	form.container!.fieldArray('members').remove(0);

	await expect.poll(() => hostsOf(root).length).toBe(1);
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(fieldOf(hostsOf(root)[0]!).readOnly).toBe(true);
	await expect(form.container!.validate()).resolves.toMatchObject({ outcome: 'invalid' });
	expect(form.container!.getSnapshot().errors['members.0']).toMatchObject({ type: 'loadPending' });
	await expect(form.container!.checkValidity()).resolves.toBe(false);
	release();
});

test('rows of equal values that swap places both keep blocking a check, with no value change to restore a fact', async () => {
	const { root, form, release } = await mount(single([]));
	form.container!.fieldArray('members').append('support');
	form.container!.fieldArray('members').append('support');
	await expect.poll(() => hostsOf(root).length).toBe(2);
	await new Promise((resolve) => setTimeout(resolve, 20));

	form.container!.fieldArray('members').swap(0, 1);

	await new Promise((resolve) => setTimeout(resolve, 20));
	await expect(form.container!.checkValidity(['members.0'])).resolves.toBe(false);
	await expect(form.container!.checkValidity(['members.1'])).resolves.toBe(false);
	release();
});

test('a submit made in code holds a lazy field a render added since, with no event of the page before it', async () => {
	const { root, form, runtime, release } = await mount(single([]));
	form.container!.fieldArray('members').append('support');
	await expect.poll(() => hostsOf(root).length).toBe(1);

	await expect(runtime().submit()).resolves.toBe('invalid');

	expect(form.container!.getSnapshot().errors['members.0']).toMatchObject({ type: 'loadPending' });
	release();
});

test('a Next made in code holds a lazy field a render added since, with no event of the page before it', async () => {
	const { root, form, runtime, release } = await mount({
		id: 'rows-wizard',
		view: { $type: 'wizard' },
		steps: [
			{ id: 'first', title: 'First', elements: [members([])] },
			{ id: 'second', title: 'Second', elements: [{ $type: 'submit', label: 'Send' }] },
		],
	});
	form.container!.fieldArray('members').append('support');
	await expect.poll(() => hostsOf(root).length).toBe(1);

	await expect(runtime().next()).resolves.toBe('invalid');

	expect(runtime().getSnapshot().current).toBe('first');
	expect(form.container!.getSnapshot().errors['members.0']).toMatchObject({ type: 'loadPending' });
	release();
});

test('a step the visitor reaches later holds its lazy field when it renders, with no interaction in it', async () => {
	const { root, form, runtime, release } = await mount({
		id: 'later-step',
		view: { $type: 'wizard' },
		steps: [
			{ id: 'first', title: 'First', elements: [{ $type: 'input', name: 'name', label: 'Name' }] },
			{ id: 'second', title: 'Second', elements: [members(['support'])] },
		],
	});

	await expect(runtime().next()).resolves.toBe('moved');

	await expect.poll(() => hostsOf(root).length).toBe(1);
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(fieldOf(hostsOf(root)[0]!).readOnly).toBe(true);
	await expect(form.container!.checkValidity()).resolves.toBe(false);
	release();
});
