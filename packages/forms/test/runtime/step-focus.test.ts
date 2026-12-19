import { describe, expect, test, vi } from 'vitest';
import { fill, setup } from './fixture';

describe('host.focusStep', () => {
	test('is asked for the new step after next, back and goTo moved', async () => {
		const { runtime, host } = setup();
		fill(runtime, { email: 'a@b.c', street: 'x' });
		expect(await runtime.next()).toBe('moved');
		expect(host.focusStep).toHaveBeenLastCalledWith('address');
		expect(await runtime.back()).toBe('moved');
		expect(host.focusStep).toHaveBeenLastCalledWith('contact');
		expect(await runtime.next()).toBe('moved');
		expect(await runtime.goTo('contact')).toBe('moved');
		expect(host.focusStep).toHaveBeenLastCalledWith('contact');
		expect(host.focusStep).toHaveBeenCalledTimes(4);
	});

	test('is asked after a submit that acts as next', async () => {
		const { runtime, host } = setup();
		fill(runtime, { email: 'a@b.c' });
		expect(await runtime.submit()).toBe('moved');
		expect(host.focusStep).toHaveBeenCalledWith('address');
	});

	test('is not asked when next finds errors: the invalid field takes focus', async () => {
		const { runtime, host } = setup();
		expect(await runtime.next()).toBe('invalid');
		expect(host.focus).toHaveBeenCalledWith(['email']);
		expect(host.focusStep).not.toHaveBeenCalled();
	});

	test('is not asked when there is nowhere to go', async () => {
		const { runtime, host } = setup();
		expect(await runtime.back()).toBe('refused');
		expect(host.focusStep).not.toHaveBeenCalled();
	});

	test('is not asked when a step is left because its constraints skipped it', async () => {
		const { runtime, host } = setup();
		fill(runtime, { email: 'a@b.c', hasCompany: true });
		await runtime.next();
		host.focusStep.mockClear();
		runtime.container.setValue('hasCompany', false);
		await vi.waitFor(() => expect(runtime.getSnapshot().current).toBe('contact'));
		expect(host.focusStep).not.toHaveBeenCalled();
	});
});
