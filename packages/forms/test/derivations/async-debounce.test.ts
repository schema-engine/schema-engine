import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { answer, controlled, fakeServer, flush, projectionEntry, start } from './async-fixtures';

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

const setup = (debounce: unknown, defaults: Record<string, unknown> = { age: 40, salary: 1 }) => {
	const server = fakeServer();
	const form = start([{ ...projectionEntry, debounce }], { fetch: server.fetch, defaults });
	return { ...server, ...form };
};

describe('an asynchronous derivation with debounce', () => {
	test('waits for quiet, then runs for the newest inputs only', async () => {
		const { runtime, requests } = setup(300);
		expect(runtime.getDerived('projection')).toEqual({ status: 'pending', value: undefined });
		await vi.advanceTimersByTimeAsync(200);
		runtime.container.setValue('age', 41);
		runtime.getDerived('projection');
		await vi.advanceTimersByTimeAsync(200);
		runtime.container.setValue('age', 42);
		runtime.getDerived('projection');
		await vi.advanceTimersByTimeAsync(299);
		expect(requests).toHaveLength(0);
		await vi.advanceTimersByTimeAsync(1);
		expect(requests).toHaveLength(1);
		expect(requests[0]?.body.age).toBe(42);
		requests[0]?.respond(answer(5));
		await flush();
		expect(runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 5 } });
	});

	test('is pending with the last answer while it waits', async () => {
		const { runtime, requests } = setup(300);
		runtime.getDerived('projection');
		await vi.advanceTimersByTimeAsync(300);
		requests[0]?.respond(answer(5));
		await flush();
		runtime.container.setValue('age', 41);
		expect(runtime.getDerived('projection')).toEqual({ status: 'pending', value: { monthlyPension: 5 } });
		await vi.advanceTimersByTimeAsync(299);
		expect(requests).toHaveLength(1);
	});

	test('runs by maxWait after the first change however long the typing goes on', async () => {
		const { runtime, requests } = setup({ wait: 100, maxWait: 250 });
		runtime.getDerived('projection');
		for (const age of [41, 42, 43]) {
			await vi.advanceTimersByTimeAsync(80);
			runtime.container.setValue('age', age);
			runtime.getDerived('projection');
		}
		expect(requests).toHaveLength(0);
		await vi.advanceTimersByTimeAsync(10);
		expect(requests).toHaveLength(1);
		expect(requests[0]?.body.age).toBe(43);
	});

	test('asks nothing of derive before the wait ends but one call that cannot request, to learn that it is asynchronous', async () => {
		const server = fakeServer();
		const { calls, registration, entry } = controlled();
		const { runtime } = start([{ ...entry, debounce: 300 }], {
			registrations: [registration],
			fetch: server.fetch,
			defaults: { age: 40 },
		});
		runtime.getDerived('years-left');
		expect(calls).toHaveLength(1);
		await expect(calls[0]?.refused).resolves.toBe(true);
		await vi.advanceTimersByTimeAsync(299);
		expect(calls).toHaveLength(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(calls).toHaveLength(2);
		expect(server.requests).toHaveLength(1);
	});

	test('is not run when the inputs went away during the wait, the form was reset or the runtime unmounted', async () => {
		const { runtime, requests, stop } = setup(300);
		runtime.getDerived('projection');
		runtime.container.setValue('age', '');
		runtime.getDerived('projection');
		await vi.advanceTimersByTimeAsync(400);
		expect(requests).toHaveLength(0);
		runtime.container.setValue('age', 40);
		runtime.getDerived('projection');
		runtime.container.reset();
		await vi.advanceTimersByTimeAsync(400);
		expect(requests).toHaveLength(0);
		runtime.getDerived('projection');
		stop();
		await vi.advanceTimersByTimeAsync(400);
		expect(requests).toHaveLength(0);
	});

	test('does not delay a synchronous derivation, which stays ready in the same pass', () => {
		const server = fakeServer();
		const years = {
			$type: 'years-to-retirement',
			id: 'years',
			retirementAge: 65,
			inputs: { age: 'age' },
			debounce: 300,
		};
		const { runtime } = start([years], { fetch: server.fetch, defaults: { age: 40 } });
		expect(runtime.getDerived('years')).toEqual({ status: 'ready', value: 25 });
		runtime.container.setValue('age', 41);
		expect(runtime.getDerived('years')).toEqual({ status: 'ready', value: 24 });
	});

	test('runs at once, with a call that is the run itself, when it has no debounce', async () => {
		const server = fakeServer();
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], {
			registrations: [registration],
			fetch: server.fetch,
			defaults: { age: 40 },
		});
		runtime.getDerived('years-left');
		expect(calls).toHaveLength(1);
		expect(server.requests).toHaveLength(1);
		await flush();
		expect(calls).toHaveLength(1);
	});
});
