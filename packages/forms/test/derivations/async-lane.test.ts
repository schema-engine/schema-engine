import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';
import { answer, controlled, fakeServer, flush, projectionEntry, spyOnWarnings, start } from './async-fixtures';
import { pensionProjection, yearsToRetirement } from './fixtures';

const { warn, failures } = spyOnWarnings();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

const setup = (inputs: { age?: number; salary?: number } = {}) => {
	const server = fakeServer();
	const form = start([projectionEntry], { fetch: server.fetch, defaults: inputs });
	return { ...server, ...form };
};

describe('an asynchronous derivation the runtime holds', () => {
	test('is pending with no value while it runs, and ready with its answer once it settles', async () => {
		const { runtime, requests } = setup({ age: 40, salary: 52000 });
		expect(runtime.getDerived('projection')).toEqual({ status: 'pending', value: undefined });
		expect(requests).toHaveLength(1);
		expect(requests[0]?.body).toEqual({ age: 40, salary: 52000 });
		requests[0]?.respond(answer(1200));
		await flush();
		expect(runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 1200 } });
	});

	test('is the same object while it is pending, and the same object once it is ready', async () => {
		const { runtime, requests } = setup({ age: 40, salary: 52000 });
		const pending = runtime.getDerived('projection');
		expect(runtime.getDerived('projection')).toBe(pending);
		runtime.container.setValue('other', 1);
		expect(runtime.getDerived('projection')).toBe(pending);
		requests[0]?.respond(answer(1200));
		await flush();
		const ready = runtime.getDerived('projection');
		expect(ready).not.toBe(pending);
		expect(runtime.getDerived('projection')).toBe(ready);
		expect(requests).toHaveLength(1);
	});

	test('tells a subscriber when the answer settles, and getDerived then gives it, as a selector over getDerived reads it', async () => {
		const { runtime, requests } = setup({ age: 40, salary: 52000 });
		const selected = () => runtime.getDerived('projection');
		let snapshot = selected();
		const seen: unknown[] = [];
		const listener = vi.fn(() => {
			const next = selected();
			if (next !== snapshot) seen.push(next);
			snapshot = next;
		});
		runtime.subscribe(listener);
		expect(snapshot).toMatchObject({ status: 'pending' });
		requests[0]?.respond(answer(1200));
		await flush();
		expect(listener).toHaveBeenCalledTimes(1);
		expect(seen).toEqual([{ status: 'ready', value: { monthlyPension: 1200 } }]);
	});

	test('does not tell a subscriber about the answer of a run that was aborted', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		runtime.container.setValue('age', 41);
		runtime.getDerived('years-left');
		const listener = vi.fn();
		runtime.subscribe(listener);
		calls[0]?.resolve(999);
		await flush();
		expect(listener).not.toHaveBeenCalled();
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'pending', value: undefined });
	});

	test('keeps the last answer as its value while it runs again, and drops it only for an answer', async () => {
		const { runtime, requests } = setup({ age: 40, salary: 52000 });
		runtime.getDerived('projection');
		requests[0]?.respond(answer(1200));
		await flush();
		runtime.container.setValue('age', 41);
		expect(runtime.getDerived('projection')).toEqual({
			status: 'pending',
			value: { monthlyPension: 1200 },
		});
		requests[1]?.respond(answer(1300));
		await flush();
		expect(runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 1300 } });
	});

	test('is idle while its inputs are absent, runs when they arrive, and idle again when one is cleared', async () => {
		const { runtime, requests } = setup();
		expect(runtime.getDerived('projection')).toEqual({ status: 'idle', reason: 'absent' });
		expect(requests).toHaveLength(0);
		runtime.container.setValue('age', 40);
		expect(runtime.getDerived('projection')).toEqual({ status: 'idle', reason: 'absent' });
		runtime.container.setValue('salary', 52000);
		expect(runtime.getDerived('projection')).toMatchObject({ status: 'pending' });
		requests[0]?.respond(answer(1200));
		await flush();
		runtime.container.setValue('salary', '');
		expect(runtime.getDerived('projection')).toEqual({ status: 'idle', reason: 'absent' });
	});

	test('does not run for a form nobody reads', async () => {
		const { runtime, requests } = setup({ age: 40, salary: 52000 });
		runtime.container.setValue('age', 41);
		runtime.getSnapshot();
		await flush();
		expect(requests).toHaveLength(0);
	});
});

describe('the run of an asynchronous derivation, when the inputs change', () => {
	test('is aborted when newer inputs arrive, and its answer is dropped', async () => {
		const { runtime, requests } = setup({ age: 40, salary: 52000 });
		runtime.getDerived('projection');
		runtime.container.setValue('age', 41);
		expect(runtime.getDerived('projection')).toMatchObject({ status: 'pending' });
		expect(requests[0]?.init.signal?.aborted).toBe(true);
		await flush();
		expect(requests).toHaveLength(2);
		expect(requests[1]?.body.age).toBe(41);
		requests[1]?.respond(answer(2));
		await flush();
		expect(runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 2 } });
	});

	test('drops the late answer for inputs A when the inputs went A, B, A, and answers with the run for the last A', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		runtime.container.setValue('age', 41);
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'pending' });
		runtime.container.setValue('age', 40);
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'pending' });
		expect(calls).toHaveLength(1);
		expect(calls[0]?.signal.aborted).toBe(true);

		calls[0]?.resolve(111);
		await flush();
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'pending', value: undefined });
		expect(calls.map(({ age }) => age)).toEqual([40, 40]);

		calls[1]?.resolve(222);
		await flush();
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 222 });
	});

	test('waits for a derive that ignores its signal before it starts the newest run, which never overlaps', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		runtime.container.setValue('age', 41);
		runtime.getDerived('years-left');
		runtime.container.setValue('age', 42);
		runtime.getDerived('years-left');
		await flush();
		expect(calls.map(({ age }) => age)).toEqual([40]);
		calls[0]?.resolve(1);
		await flush();
		expect(calls.map(({ age }) => age)).toEqual([40, 42]);
		calls[1]?.resolve(3);
		await flush();
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 3 });
	});

	test('starts the newest run at once for a derive that gives up when its signal aborts', async () => {
		const { runtime, requests } = setup({ age: 40, salary: 52000 });
		runtime.getDerived('projection');
		runtime.container.setValue('age', 41);
		runtime.getDerived('projection');
		runtime.container.setValue('age', 42);
		runtime.getDerived('projection');
		await flush();
		expect(requests.map(({ body }) => body.age)).toEqual([40, 42]);
	});

	test('is aborted when an input is hidden, which makes the derivation idle', async () => {
		const hidden = {
			$type: 'number',
			name: 'age',
			constraints: [{ $type: 'hide', field: '$.salary', operator: 'equals', value: 1 }],
		};
		const server = fakeServer();
		const { runtime } = start([projectionEntry], {
			fetch: server.fetch,
			elements: [hidden, { $type: 'number', name: 'salary' }],
			defaults: { age: 40, salary: 52000 },
		});
		runtime.getDerived('projection');
		expect(server.requests).toHaveLength(1);
		runtime.container.setValue('salary', 1);
		expect(runtime.getDerived('projection')).toEqual({ status: 'idle', reason: 'absent' });
		expect(server.requests[0]?.init.signal?.aborted).toBe(true);
		server.requests[0]?.respond(answer(5));
		await flush();
		expect(runtime.getDerived('projection')).toEqual({ status: 'idle', reason: 'absent' });
	});

	test('is aborted when an input is cleared, and the answer it was waiting for never shows', async () => {
		const { runtime, requests } = setup({ age: 40, salary: 52000 });
		runtime.getDerived('projection');
		runtime.container.setValue('age', '');
		expect(runtime.getDerived('projection')).toEqual({ status: 'idle', reason: 'absent' });
		expect(requests[0]?.init.signal?.aborted).toBe(true);
	});

	test('is aborted when an input stops being valid, which makes the derivation idle with reason invalid', async () => {
		const strict = defineDerivation({
			...pensionProjection,
			$type: 'strict-projection',
			input: z.strictObject({ age: z.number().check(z.gte(18)), salary: z.number() }),
		});
		const server = fakeServer();
		const { runtime } = start([{ ...projectionEntry, $type: 'strict-projection' }], {
			registrations: [strict],
			fetch: server.fetch,
			defaults: { age: 40, salary: 1 },
		});
		runtime.getDerived('projection');
		runtime.container.setValue('age', 7);
		expect(runtime.getDerived('projection')).toMatchObject({ status: 'idle', reason: 'invalid' });
		expect(server.requests[0]?.init.signal?.aborted).toBe(true);
	});

	test('a dependent of it is pending while it runs, and runs when it is ready', async () => {
		const server = fakeServer();
		const sum = {
			$type: 'insured-sum',
			id: 'sum',
			inputs: { salary: 'salary', years: { $from: 'projection', path: 'monthlyPension' } },
		};
		const { runtime, requests } = (() => {
			const form = start([projectionEntry, sum], { fetch: server.fetch, defaults: { age: 40, salary: 10 } });
			return { runtime: form.runtime, requests: server.requests };
		})();
		expect(runtime.getDerived('sum')).toEqual({ status: 'pending', value: undefined });
		requests[0]?.respond(answer(3));
		await flush();
		expect(runtime.getDerived('sum')).toEqual({ status: 'ready', value: 30 });
	});
});

describe('the runtime of a form with asynchronous derivations', () => {
	test('gives idle before it is mounted and calls nothing that reaches out: server markup and the first render hold no request', async () => {
		const server = fakeServer();
		const { runtime, stop } = start([projectionEntry], {
			fetch: server.fetch,
			defaults: { age: 40, salary: 52000 },
			mounted: false,
		});
		expect(runtime.getDerived('projection')).toEqual({ status: 'idle', reason: 'unmounted' });
		expect(runtime.getDerived('projection')).toEqual({ status: 'idle', reason: 'unmounted' });
		await flush();
		expect(server.requests).toHaveLength(0);
		stop();
	});

	test('is idle as unmounted before it is mounted, and derive is not called, whatever is read or changed', () => {
		const server = fakeServer();
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], {
			registrations: [registration],
			fetch: server.fetch,
			defaults: { age: 40 },
			mounted: false,
		});
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'unmounted' });
		runtime.container.setValue('age', 41);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'unmounted' });
		expect(calls).toHaveLength(0);
		expect(server.requests).toHaveLength(0);
	});

	test('runs once it is mounted, tells its subscribers, and starts a call that may request', async () => {
		const server = fakeServer();
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], {
			registrations: [registration],
			fetch: server.fetch,
			defaults: { age: 40 },
			mounted: false,
		});
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'unmounted' });
		const listener = vi.fn();
		runtime.subscribe(listener);
		runtime.mount();
		expect(listener).toHaveBeenCalled();
		expect(runtime.getDerived('years-left')).toEqual({ status: 'pending', value: undefined });
		expect(calls).toHaveLength(1);
	});

	test('runs a synchronous derivation before it is mounted, with a signal that is never aborted', () => {
		const seen: boolean[] = [];
		const watching = defineDerivation({
			...yearsToRetirement,
			$type: 'watching-years',
			derive: ({ inputs, signal }) => {
				seen.push(signal.aborted);
				return inputs.age;
			},
		});
		const { runtime } = start(
			[{ $type: 'watching-years', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } }],
			{ registrations: [watching], defaults: { age: 40 }, mounted: false },
		);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 40 });
		expect(seen).toEqual([false]);
	});

	test('aborts what runs when it unmounts, and runs again when it is mounted again', async () => {
		const server = fakeServer();
		const { runtime, stop } = start([projectionEntry], { fetch: server.fetch, defaults: { age: 40, salary: 1 } });
		runtime.getDerived('projection');
		stop();
		expect(server.requests[0]?.init.signal?.aborted).toBe(true);
		server.requests[0]?.respond(answer(9));
		await flush();
		runtime.mount();
		expect(runtime.getDerived('projection')).toMatchObject({ status: 'pending' });
		expect(server.requests).toHaveLength(2);
		server.requests[1]?.respond(answer(8));
		await flush();
		expect(runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 8 } });
	});

	test('keeps what a derivation answered when it unmounts and mounts again, as the first render of a remount reads it', async () => {
		const server = fakeServer();
		const { runtime, stop } = start([projectionEntry], { fetch: server.fetch, defaults: { age: 40, salary: 1 } });
		runtime.getDerived('projection');
		server.requests[0]?.respond(answer(7));
		await flush();
		stop();
		runtime.mount();
		expect(runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 7 } });
		expect(server.requests).toHaveLength(1);
	});

	test('aborts a run when the form is reset, drops its answer, and runs for the values the reset restored', async () => {
		const server = fakeServer();
		const { runtime } = start([projectionEntry], { fetch: server.fetch, defaults: { age: 40, salary: 1 } });
		runtime.getDerived('projection');
		runtime.container.setValue('age', 50);
		runtime.getDerived('projection');
		await flush();
		runtime.container.reset();
		expect(server.requests.every(({ init }) => init.signal?.aborted)).toBe(true);
		server.requests[1]?.respond(answer(5));
		await flush();
		expect(runtime.getDerived('projection')).toMatchObject({ status: 'pending', value: undefined });
		expect(server.requests.at(-1)?.body.age).toBe(40);
		server.requests.at(-1)?.respond(answer(6));
		await flush();
		expect(runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 6 } });
	});

	test('drops the answer of a run that a reset aborted even when its derive ignores the signal', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		runtime.container.reset();
		expect(calls[0]?.signal.aborted).toBe(true);
		calls[0]?.resolve(5);
		await flush();
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'pending', value: undefined });
		expect(calls).toHaveLength(2);
	});

	test('holds a synchronous derivation next to an asynchronous one, and the sync one is never pending', async () => {
		const server = fakeServer();
		const years = { $type: 'years-to-retirement', id: 'years', retirementAge: 65, inputs: { age: 'age' } };
		const { runtime } = start([projectionEntry, years], { fetch: server.fetch, defaults: { age: 40, salary: 1 } });
		expect(runtime.getDerived('years')).toEqual({ status: 'ready', value: 25 });
		expect(runtime.getDerived('projection')).toMatchObject({ status: 'pending' });
		runtime.container.setValue('age', 41);
		expect(runtime.getDerived('years')).toEqual({ status: 'ready', value: 24 });
	});

	test('logs nothing for a run that is aborted, which is silent', async () => {
		const { runtime, requests } = setup({ age: 40, salary: 1 });
		runtime.getDerived('projection');
		runtime.container.setValue('age', 41);
		runtime.getDerived('projection');
		await flush();
		requests[0]?.fail(new DOMException('aborted', 'AbortError'));
		await flush();
		expect(failures()).toEqual([]);
	});
});
