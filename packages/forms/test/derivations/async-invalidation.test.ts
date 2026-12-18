import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createRegistry } from '@schema-engine/registry';
import { createDerivedStore, type DerivedStoreSource } from '@/derivations/derived-store';
import { globalFetch } from '@/lib/form-fetch';
import type { AnyDerivationRegistration } from '@/derivations/types';
import { controlled, flush, spyOnWarnings, start } from './async-fixtures';
import { insuredSum } from './fixtures';

const { warn } = spyOnWarnings();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

describe('an asynchronous run that a change of the inputs overtook, with nothing reading in between', () => {
	test('is aborted at the change, and nothing new starts until something reads', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		runtime.container.setValue('age', 41);
		expect(calls[0]?.signal.aborted).toBe(true);
		await flush();
		expect(calls).toHaveLength(1);
	});

	test('is dropped when its answer arrives: it is not shown, not announced and not cached', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		runtime.container.setValue('age', 41);
		const listener = vi.fn();
		runtime.subscribe(listener);
		calls[0]?.resolve(25);
		await flush();
		expect(listener).not.toHaveBeenCalled();
		runtime.container.setValue('age', 40);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'pending', value: undefined });
		expect(calls.map(({ age }) => age)).toEqual([40, 40]);
	});

	test('is aborted when its input is cleared, and nothing runs for the absent input', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		runtime.container.setValue('age', '');
		expect(calls[0]?.signal.aborted).toBe(true);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'absent' });
		expect(calls).toHaveLength(1);
	});

	test('is aborted when a derivation it reads from stops being ready, which a dependent only learns by its upstream', async () => {
		const upstream = controlled('upstream-years');
		const dependent = controlled('dependent-years');
		const { runtime } = start(
			[
				{ ...upstream.entry, id: 'upstream' },
				{ ...dependent.entry, id: 'dependent', inputs: { age: { $from: 'upstream' } } },
			],
			{ registrations: [upstream.registration, dependent.registration], defaults: { age: 40 } },
		);
		runtime.getDerived('dependent');
		upstream.calls[0]?.resolve(25);
		await flush();
		runtime.getDerived('dependent');
		expect(dependent.calls.map(({ age }) => age)).toEqual([25]);
		runtime.container.setValue('age', 41);
		expect(dependent.calls[0]?.signal.aborted).toBe(true);
	});
});

describe('an asynchronous derivation a dependent reads', () => {
	test('is not started for a dependent whose own field input is absent', async () => {
		const upstream = controlled('upstream-years');
		const { runtime } = start(
			[
				{ ...upstream.entry, id: 'years-left' },
				{ $type: 'insured-sum', id: 'insured', inputs: { salary: 'salary', years: { $from: 'years-left' } } },
			],
			{ registrations: [upstream.registration, insuredSum], defaults: { age: 40 } },
		);
		expect(runtime.getDerived('insured')).toEqual({ status: 'idle', reason: 'absent' });
		expect(upstream.calls).toHaveLength(0);
	});
});

describe('a debounced derivation', () => {
	test('starts nothing when its wait ends over inputs that nothing read again, and starts on the next read', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([{ ...entry, debounce: 300 }], {
			registrations: [registration],
			defaults: { age: 40 },
		});
		runtime.getDerived('years-left');
		await vi.advanceTimersByTimeAsync(200);
		runtime.container.setValue('age', 41);
		await vi.advanceTimersByTimeAsync(200);
		expect(calls).toHaveLength(0);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'pending', value: undefined });
		await vi.advanceTimersByTimeAsync(300);
		expect(calls.map(({ age }) => age)).toEqual([41]);
	});

	test('keeps counting its maxWait from the first change, though every change is announced to the store', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([{ ...entry, debounce: { wait: 300, maxWait: 500 } }], {
			registrations: [registration],
			defaults: { age: 40 },
		});
		runtime.getDerived('years-left');
		for (const age of [41, 42, 43]) {
			await vi.advanceTimersByTimeAsync(200);
			runtime.container.setValue('age', age);
			runtime.getDerived('years-left');
		}
		await vi.advanceTimersByTimeAsync(100);
		expect(calls.map(({ age }) => age)).toEqual([42]);
	});
});

/** A store over a source the test changes, for what the runtime does not show: reads with no announcement of a change. */
function storeOf(
	registration: AnyDerivationRegistration,
	entries: Array<{ $type: string; id: string; inputs: Record<string, unknown>; debounce?: number }>,
	more: AnyDerivationRegistration[] = [],
) {
	let current: DerivedStoreSource = { generation: 0, values: { age: 40 }, participation: { fields: {} } };
	const onChange = vi.fn();
	const store = createDerivedStore({
		derivations: entries as never,
		registry: createRegistry('Derivation', [registration, ...more]),
		fetch: globalFetch,
		origins: [],
		onChange,
		read: () => current,
		unverified: new Set(),
	});
	return {
		store,
		onChange,
		set: (age: number) => {
			current = { ...current, values: { age } };
		},
	};
}

describe('the store, whatever tells it of a change', () => {
	test('drops and does not cache an answer whose inputs are no longer current, even when nothing announced the change', async () => {
		const { calls, registration, entry } = controlled();
		const { store, set } = storeOf(registration as unknown as AnyDerivationRegistration, [entry]);
		const stop = store.mount();
		store.get('years-left');
		set(41);
		calls[0]?.resolve(25);
		await flush();
		set(40);
		expect(store.get('years-left')).toEqual({ status: 'pending', value: undefined });
		expect(calls.map(({ age }) => age)).toEqual([40, 40]);
		stop();
	});

	test('aborts the run of a dependent when it is read while its upstream is pending', async () => {
		const upstream = controlled('upstream-years');
		const dependent = controlled('dependent-years');
		const { store, set } = storeOf(
			upstream.registration as unknown as AnyDerivationRegistration,
			[
				{ ...upstream.entry, id: 'upstream' },
				{ ...dependent.entry, id: 'dependent', inputs: { age: { $from: 'upstream' } } },
			],
			[dependent.registration as unknown as AnyDerivationRegistration],
		);
		const stop = store.mount();
		store.get('dependent');
		upstream.calls[0]?.resolve(25);
		await flush();
		store.get('dependent');
		expect(dependent.calls.map(({ age }) => age)).toEqual([25]);
		set(41);
		expect(store.get('dependent')).toMatchObject({ status: 'pending' });
		expect(dependent.calls[0]?.signal.aborted).toBe(true);
		stop();
	});

	test('aborts the run of the inputs it left when it returns to inputs it answered, and keeps the last answer', async () => {
		const { calls, registration, entry } = controlled();
		const { store, set } = storeOf(registration as unknown as AnyDerivationRegistration, [entry]);
		const stop = store.mount();
		store.get('years-left');
		calls[0]?.resolve(25);
		await flush();
		set(41);
		expect(store.get('years-left')).toEqual({ status: 'pending', value: 25 });
		set(40);
		expect(store.get('years-left')).toEqual({ status: 'ready', value: 25 });
		expect(calls[1]?.signal.aborted).toBe(true);
		calls[1]?.resolve(24);
		await flush();
		set(42);
		expect(store.get('years-left')).toEqual({ status: 'pending', value: 25 });
		stop();
	});

	test('leaves no timer behind when it unmounts in the middle of a wait', () => {
		const { registration, entry } = controlled();
		const { store } = storeOf(registration as unknown as AnyDerivationRegistration, [{ ...entry, debounce: 300 }]);
		const stop = store.mount();
		store.get('years-left');
		expect(vi.getTimerCount()).toBe(1);
		stop();
		expect(vi.getTimerCount()).toBe(0);
	});

	test('keeps the answer it holds across an unmount and a mount, as the same object', async () => {
		const { calls, registration, entry } = controlled();
		const { store } = storeOf(registration as unknown as AnyDerivationRegistration, [entry]);
		const stop = store.mount();
		store.get('years-left');
		calls[0]?.resolve(25);
		await flush();
		const ready = store.get('years-left');
		expect(ready).toEqual({ status: 'ready', value: 25 });
		stop();
		store.mount();
		expect(store.get('years-left')).toBe(ready);
	});
});
