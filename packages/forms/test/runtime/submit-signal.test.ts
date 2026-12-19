import { describe, expect, test, vi } from 'vitest';
import type { SubmitOutcome } from '@/runtime';
import { fill, gateReached, releaseGate, setup, wizardConfig } from './fixture';

const toLastStep = async (runtime: ReturnType<typeof setup>['runtime']) => {
	fill(runtime, { email: 'a@b.c', street: 's' });
	await runtime.next();
	await runtime.next();
	fill(runtime, { card: 'c' });
};

/** A wizard whose payment step is held by a rule until the gate releases it. */
const gated = () => {
	const config = wizardConfig();
	Object.assign(config.steps[3]!, { elements: [{ $type: 'input', name: 'card', rules: [{ $type: 'gate' }] }] });
	return config;
};

describe('submit with a signal', () => {
	test('starts nothing when the signal is aborted already', async () => {
		const onSubmit = vi.fn();
		const { runtime, host, seen } = setup(wizardConfig(), { onSubmit });
		await toLastStep(runtime);
		const listener = vi.fn();
		runtime.subscribe(listener);
		host.sync.mockClear();
		seen.length = 0;

		expect(await runtime.submit({ signal: AbortSignal.abort() })).toBe('cancelled');

		expect(listener).not.toHaveBeenCalled();
		expect(host.sync).not.toHaveBeenCalled();
		expect(seen).toEqual([]);
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('gives up the submission its abort finds being checked', async () => {
		const onSubmit = vi.fn();
		const { runtime, gate } = setup(gated(), { onSubmit });
		await toLastStep(runtime);
		const call = new AbortController();
		const submitting = runtime.submit({ signal: call.signal });
		await gateReached(gate);

		call.abort();
		expect(runtime.getSnapshot().submission).toEqual({ status: 'idle', failures: [], submitCount: 0 });
		await releaseGate(gate);

		expect(await submitting).toBe('cancelled');
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('gives up the step change its abort finds being checked, and stays on the step', async () => {
		const { runtime, gate } = setup(wizardConfig({}, [{ $type: 'gate' }]));
		fill(runtime, { email: 'a@b.c' });
		const call = new AbortController();
		const submitting = runtime.submit({ signal: call.signal });
		await gateReached(gate);

		call.abort();
		expect(runtime.getSnapshot().navigating).toBe(false);
		await releaseGate(gate);

		expect(await submitting).toBe('cancelled');
		expect(runtime.getSnapshot().current).toBe('contact');
	});

	test.each([
		['submission', gated, toLastStep, 'card'],
		[
			'step change',
			() => wizardConfig({}, [{ $type: 'gate' }]),
			async (runtime: ReturnType<typeof setup>['runtime']) => fill(runtime, { email: 'a@b.c' }),
			'email',
		],
	])('records nothing of the %s it gave up, though its rule refuses afterwards', async (_, config, reach, field) => {
		const { runtime, gate } = setup(config());
		await reach(runtime);
		const call = new AbortController();
		const submitting = runtime.submit({ signal: call.signal });
		await gateReached(gate);

		call.abort();

		expect(await submitting).toBe('cancelled');
		const { errors, validating } = runtime.container.getSnapshot();
		expect({ errors, validating }).toEqual({ errors: {}, validating: {} });
		await releaseGate(gate, false);
		await new Promise((resolve) => setTimeout(resolve, 0));
		const settled = runtime.container.getSnapshot();
		expect([settled.errors, settled.validating]).toEqual([{}, {}]);
		runtime.container.setValue(field, 'other');
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(gate.waiting).toHaveLength(0);
	});

	test('leaves an earlier check to record what it finds once the later submission is given up', async () => {
		const { runtime, gate } = setup(gated());
		await toLastStep(runtime);
		const earlier = runtime.container.validate(['card']);
		await gateReached(gate);
		const call = new AbortController();
		const submitting = runtime.submit({ signal: call.signal });
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(2));

		call.abort();
		const [answerEarlier, answerSubmission] = gate.waiting.splice(0);
		await submitting;
		answerSubmission!();
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(runtime.container.getSnapshot().validating).toEqual({ card: true });
		answerEarlier!(false);
		await earlier;

		expect(Object.keys(runtime.container.getSnapshot().errors)).toEqual(['card']);
		expect(runtime.container.getSnapshot().validating).toEqual({});
	});

	test('links its signal to no command but its own, though a subscriber resets and submits again as it starts', async () => {
		const { runtime, gate } = setup(wizardConfig({}, [{ $type: 'gate' }]));
		fill(runtime, { email: 'a@b.c' });
		let second: Promise<SubmitOutcome> | undefined;
		const stop = runtime.subscribe(() => {
			stop();
			runtime.container.reset();
			fill(runtime, { email: 'd@e.f' });
			second = runtime.submit();
		});
		const call = new AbortController();
		const first = runtime.submit({ signal: call.signal });
		await gateReached(gate);

		call.abort();
		await releaseGate(gate);

		expect([await first, await second]).toEqual(['busy', 'moved']);
	});

	test('ends at once when its abort finds a step action running', async () => {
		const { runtime, held, gate } = setup(wizardConfig());
		held.add('step_leave');
		fill(runtime, { email: 'a@b.c' });
		const call = new AbortController();
		const submitting = runtime.submit({ signal: call.signal });
		await gateReached(gate);

		call.abort();
		const running = new Promise((resolve) => setTimeout(resolve, 0, 'still running'));

		expect(await Promise.race([submitting, running])).toBe('cancelled');
		await releaseGate(gate);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(runtime.getSnapshot().current).toBe('contact');
	});

	test('keeps a submission whose actions started, though its status was cleared', async () => {
		let finish: (() => void) | undefined;
		const onSubmit = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		);
		const { runtime } = setup(wizardConfig(), { onSubmit });
		await toLastStep(runtime);
		const call = new AbortController();
		const submitting = runtime.submit({ signal: call.signal });
		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());

		runtime.clearSubmission();
		call.abort();

		const next = runtime.submit();
		const running = new Promise((resolve) => setTimeout(resolve, 0, 'running'));
		expect(await Promise.race([next, running])).toBe('busy');
		finish!();
		expect(await submitting).toBe('submitted');
	});

	test('lets a submission whose actions started run to its end', async () => {
		const call = new AbortController();
		const onSubmit = vi.fn(() => call.abort());
		const { runtime } = setup(wizardConfig(), { onSubmit });
		await toLastStep(runtime);

		expect(await runtime.submit({ signal: call.signal })).toBe('submitted');
		expect(runtime.getSnapshot().submission.status).toBe('success');
	});

	test('gives up nothing of the command that kept it busy', async () => {
		const onSubmit = vi.fn();
		const { runtime, gate } = setup(gated(), { onSubmit });
		await toLastStep(runtime);
		const submitting = runtime.submit();
		await gateReached(gate);
		const call = new AbortController();

		expect(await runtime.submit({ signal: call.signal })).toBe('busy');
		call.abort();
		await releaseGate(gate);

		expect(await submitting).toBe('submitted');
		expect(onSubmit).toHaveBeenCalledOnce();
	});

	test('gives up nothing once its own command ended', async () => {
		const onSubmit = vi.fn();
		const { runtime, gate } = setup(gated(), { onSubmit });
		fill(runtime, { email: 'a@b.c', street: 's', card: 'c' });
		const call = new AbortController();
		expect(await runtime.submit({ signal: call.signal })).toBe('moved');
		await runtime.next();
		const submitting = runtime.submit();
		await gateReached(gate);

		call.abort();
		await releaseGate(gate);

		expect(await submitting).toBe('submitted');
	});

	test.each([
		[
			'the publish that starts it',
			(runtime: ReturnType<typeof setup>['runtime']) => runtime.getSnapshot().submission.status === 'idle',
		],
		[
			'the publish that says it is validating',
			(runtime: ReturnType<typeof setup>['runtime']) => runtime.getSnapshot().submission.status === 'validating',
		],
	])('records nothing when a subscriber aborts during %s', async (_, at) => {
		const { runtime } = setup();
		await toLastStep(runtime);
		fill(runtime, { card: '' });
		const call = new AbortController();
		const stop = runtime.subscribe(() => {
			if (at(runtime)) call.abort();
		});

		expect(await runtime.submit({ signal: call.signal })).toBe('cancelled');
		stop();

		expect(runtime.getSnapshot().submission.status).toBe('idle');
		expect(runtime.container.getSnapshot().errors).toEqual({});
	});

	test('records nothing when host.sync aborts', async () => {
		const { runtime, host } = setup();
		await toLastStep(runtime);
		fill(runtime, { card: '' });
		const call = new AbortController();
		host.sync.mockImplementationOnce(() => call.abort());

		expect(await runtime.submit({ signal: call.signal })).toBe('cancelled');

		expect(runtime.getSnapshot().submission.status).toBe('idle');
		expect(runtime.container.getSnapshot().errors).toEqual({});
	});
});
