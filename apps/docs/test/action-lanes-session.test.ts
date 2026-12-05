import { describe, expect, test, vi } from 'vitest';
import {
	ActionLanesSession,
	type LaneEvent,
	type LaneId,
	type LaneRunState,
} from '../src/components/action-flow/action-lanes-session';
import type { PlaygroundSleep } from '../src/components/action-flow/action-playground-session';

/** A sleep the test ends by hand: `release` finishes the oldest run still sleeping, and an abort rejects it. */
function createGate() {
	const pending: Array<() => void> = [];
	const sleep: PlaygroundSleep = (_ms, signal) =>
		new Promise((resolve, reject) => {
			if (signal.aborted) {
				reject(new DOMException('Aborted', 'AbortError'));
				return;
			}
			const finish = () => {
				signal.removeEventListener('abort', onAbort);
				resolve();
			};
			const onAbort = () => {
				pending.splice(pending.indexOf(finish), 1);
				reject(new DOMException('Aborted', 'AbortError'));
			};
			signal.addEventListener('abort', onAbort, { once: true });
			pending.push(finish);
		});
	return {
		sleep,
		release: () => pending.shift()?.(),
		releaseAll: () => pending.splice(0).forEach((finish) => finish()),
		pendingCount: () => pending.length,
	};
}

const DEBOUNCE_MS = 20;

function create() {
	const gate = createGate();
	const session = new ActionLanesSession({ sleep: gate.sleep, debounceMs: DEBOUNCE_MS });
	const stateOf = (lane: LaneId, n: number): LaneRunState | undefined =>
		session
			.snapshot()
			.lanes.find((candidate) => candidate.id === lane)
			?.runs.find((run) => run.n === n)?.state;
	return { gate, session, stateOf, events: () => session.snapshot().events };
}

const order = (events: readonly LaneEvent[], lane: LaneId) =>
	events.filter((event) => event.lane === lane).map((event) => `${event.n}:${event.state}`);

describe('action lanes session', () => {
	test('a debounced entry aborts the run in flight and starts the newer one after it settled', async () => {
		const { gate, session, stateOf, events } = create();
		session.fire();
		await vi.waitFor(() => expect(stateOf('debounced', 1)).toBe('running'));
		expect(stateOf('debounced', 1)).toBe('running');

		session.fire();
		await vi.waitFor(() => expect(stateOf('debounced', 2)).toBe('running'));

		expect(stateOf('debounced', 1)).toBe('aborted');
		expect(order(events(), 'debounced')).toEqual(['1:running', '1:aborted', '2:running']);
		await vi.waitFor(() => {
			gate.releaseAll();
			expect(stateOf('debounced', 2)).toBe('done');
		});
		session.dispose();
	});

	test('a debounced run waits out its delay before it starts', async () => {
		const { session, stateOf } = create();
		session.fire();
		expect(stateOf('debounced', 1)).toBe('waiting');
		await vi.waitFor(() => expect(stateOf('debounced', 1)).toBe('running'));
		session.dispose();
	});

	test('a fire inside the delay replaces the run that was still waiting and runs once', async () => {
		const { gate, session, stateOf, events } = create();
		session.fire();
		session.fire();
		await vi.waitFor(() => expect(stateOf('debounced', 2)).toBe('running'));

		expect(stateOf('debounced', 1)).toBe('replaced');
		expect(order(events(), 'debounced')).toEqual(['1:replaced', '2:running']);
		await vi.waitFor(() => {
			gate.releaseAll();
			expect(stateOf('debounced', 2)).toBe('done');
		});
		session.dispose();
	});

	test('a plain entry keeps every run and starts the next only after the one in flight is done', async () => {
		const { gate, session, stateOf, events } = create();
		session.fire();
		await vi.waitFor(() => expect(stateOf('debounced', 1)).toBe('running'));
		session.fire();
		await vi.waitFor(() => expect(stateOf('debounced', 1)).toBe('aborted'));
		expect(stateOf('plain', 1)).toBe('running');
		expect(stateOf('plain', 2)).toBe('waiting');

		await vi.waitFor(() => {
			gate.release();
			expect(stateOf('plain', 2)).toBe('running');
		});
		expect(stateOf('plain', 1)).toBe('done');
		expect(order(events(), 'plain')).toEqual(['1:running', '1:done', '2:running']);
		session.dispose();
	});

	test('the lanes of the two entries are separate: a plain run is not held by the debounced run', async () => {
		const { gate, session, stateOf } = create();
		session.fire();
		await vi.waitFor(() => expect(stateOf('debounced', 1)).toBe('running'));
		await vi.waitFor(() => expect(stateOf('plain', 1)).toBe('running'));
		expect(gate.pendingCount()).toBe(2);
		session.dispose();
	});

	test('reset aborts what runs, drops what waits and clears the lanes', async () => {
		const { gate, session, stateOf } = create();
		session.fire();
		await vi.waitFor(() => expect(stateOf('plain', 1)).toBe('running'));
		session.fire();
		session.reset();

		expect(session.snapshot().phase).toBe('idle');
		expect(session.snapshot().lanes.every((lane) => lane.runs.length === 0)).toBe(true);
		await vi.waitFor(() => expect(gate.pendingCount()).toBe(0));
		await new Promise((resolve) => setTimeout(resolve, DEBOUNCE_MS * 2));
		expect(session.snapshot().events).toEqual([]);
		session.fire();
		await vi.waitFor(() => expect(stateOf('plain', 1)).toBe('running'));
		session.dispose();
	});
});
