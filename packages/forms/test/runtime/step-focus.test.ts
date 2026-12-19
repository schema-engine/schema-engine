import { describe, expect, test, vi } from 'vitest';
import { fill, gateReached, releaseGate, setup } from './fixture';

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

	test('is asked as soon as the step is current, not after a slow step_enter action', async () => {
		const { runtime, host, held, gate } = setup();
		held.add('step_enter');
		fill(runtime, { email: 'a@b.c' });
		const moving = runtime.next();
		await gateReached(gate);
		expect(runtime.getSnapshot().current).toBe('address');
		expect(host.focusStep).toHaveBeenCalledWith('address');
		await releaseGate(gate);
		expect(await moving).toBe('moved');
		expect(host.focusStep).toHaveBeenCalledTimes(1);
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
