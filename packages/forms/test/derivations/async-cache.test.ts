import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { defineDerivation } from '@/derivations/define-derivation';
import { createDerivationCache, DERIVATION_CACHE_LIMIT, inputsKey } from '@/derivations/derivation-cache';
import { answer, fakeServer, flush, projectionEntry, spyOnWarnings, start } from './async-fixtures';
import { yearsToRetirement } from './fixtures';

const { warn } = spyOnWarnings();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

const setup = (entries: Record<string, unknown>[] = [projectionEntry]) => {
	const server = fakeServer();
	const form = start(entries, { fetch: server.fetch, defaults: { age: 40, salary: 1 } });
	return { ...server, ...form };
};

/** Reads the derivation, and answers the request it made, if any, with `age`. */
async function settle(
	{ runtime, requests }: Pick<ReturnType<typeof setup>, 'runtime' | 'requests'>,
	id = 'projection',
): Promise<ReturnType<typeof runtime.getDerived>> {
	const before = requests.length;
	runtime.getDerived(id);
	await flush();
	if (requests.length > before) requests.at(-1)?.respond(answer(requests.at(-1)?.body.age ?? 0));
	await flush();
	return runtime.getDerived(id);
}

describe('the answers a runtime keeps for an asynchronous derivation', () => {
	test('give inputs it saw before a ready result at once, with no request, and no pending in between', async () => {
		const form = setup();
		await settle(form);
		form.runtime.container.setValue('age', 41);
		await settle(form);
		expect(form.requests).toHaveLength(2);
		form.runtime.container.setValue('age', 40);
		expect(form.runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 40 } });
		await flush();
		expect(form.requests).toHaveLength(2);
	});

	test('are the same object as before while the inputs stay, and tell no subscriber', async () => {
		const form = setup();
		await settle(form);
		form.runtime.container.setValue('age', 41);
		await settle(form);
		form.runtime.container.setValue('age', 40);
		const listener = vi.fn();
		form.runtime.subscribe(listener);
		const hit = form.runtime.getDerived('projection');
		expect(form.runtime.getDerived('projection')).toBe(hit);
		await flush();
		expect(listener).not.toHaveBeenCalled();
	});

	test('are kept for each derivation id apart, even for one $type and the same inputs', async () => {
		const second = { ...projectionEntry, id: 'second' };
		const form = setup([projectionEntry, second]);
		await settle(form);
		await settle(form, 'second');
		expect(form.requests).toHaveLength(2);
	});

	test('hold the 32 newest inputs of a derivation, and ask again for the oldest', async () => {
		const form = setup();
		expect(DERIVATION_CACHE_LIMIT).toBe(32);
		for (let age = 1; age <= 33; age += 1) {
			form.runtime.container.setValue('age', age);
			await settle(form);
		}
		expect(form.requests).toHaveLength(33);
		form.runtime.container.setValue('age', 2);
		expect(form.runtime.getDerived('projection')).toMatchObject({ status: 'ready' });
		form.runtime.container.setValue('age', 33);
		expect(form.runtime.getDerived('projection')).toMatchObject({ status: 'ready' });
		expect(form.requests).toHaveLength(33);
		form.runtime.container.setValue('age', 1);
		expect(form.runtime.getDerived('projection')).toMatchObject({ status: 'pending' });
		await flush();
		expect(form.requests).toHaveLength(34);
	});

	test('keep the last answer for the next pending result, as an answer from the cache is one', async () => {
		const form = setup();
		await settle(form);
		form.runtime.container.setValue('age', 41);
		await settle(form);
		form.runtime.container.setValue('age', 40);
		form.runtime.getDerived('projection');
		form.runtime.container.setValue('age', 42);
		expect(form.runtime.getDerived('projection')).toEqual({
			status: 'pending',
			value: { monthlyPension: 40 },
		});
	});

	test('are cleared by a reset, so the inputs it restores are asked for again', async () => {
		const form = setup();
		await settle(form);
		expect(form.requests).toHaveLength(1);
		form.runtime.container.reset();
		expect(form.runtime.getDerived('projection')).toMatchObject({ status: 'pending', value: undefined });
		await flush();
		expect(form.requests).toHaveLength(2);
	});

	test('are kept when the runtime unmounts and mounts again', async () => {
		const form = setup();
		await settle(form);
		form.runtime.container.setValue('age', 41);
		await settle(form);
		form.stop();
		form.runtime.mount();
		form.runtime.container.setValue('age', 40);
		expect(form.runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 40 } });
		expect(form.requests).toHaveLength(2);
	});

	test('begin empty for a new runtime, as a change of the config makes one', async () => {
		const server = fakeServer();
		const first = start([projectionEntry], { fetch: server.fetch, defaults: { age: 40, salary: 1 } });
		await settle({ runtime: first.runtime, requests: server.requests });
		const again = start([projectionEntry], { fetch: server.fetch, defaults: { age: 40, salary: 1 } });
		expect(again.runtime.getDerived('projection')).toMatchObject({ status: 'pending' });
		expect(server.requests).toHaveLength(2);
	});

	test('never hold a failure, so the same inputs are asked for again', async () => {
		const form = setup();
		form.runtime.getDerived('projection');
		form.requests[0]?.respond(answer(0, 500));
		await flush();
		expect(form.runtime.getDerived('projection')).toMatchObject({ status: 'error' });
		form.runtime.container.setValue('age', 41);
		await settle(form);
		form.runtime.container.setValue('age', 40);
		expect(form.runtime.getDerived('projection')).toMatchObject({ status: 'pending' });
		await flush();
		expect(form.requests).toHaveLength(3);
	});

	test('are not kept for a synchronous derivation, which runs again for inputs it saw', () => {
		const calls: number[] = [];
		const counting = defineDerivation({
			...yearsToRetirement,
			$type: 'counting-years',
			derive: ({ inputs }) => {
				calls.push(inputs.age);
				return inputs.age;
			},
		});
		const { runtime } = start(
			[{ $type: 'counting-years', id: 'years', retirementAge: 65, inputs: { age: 'age' } }],
			{
				registrations: [counting],
				defaults: { age: 40 },
			},
		);
		runtime.getDerived('years');
		runtime.container.setValue('age', 41);
		runtime.getDerived('years');
		runtime.container.setValue('age', 40);
		runtime.getDerived('years');
		expect(calls).toEqual([40, 41, 40]);
	});
});

describe('the cache of a derivation', () => {
	test('writes the inputs in key order, so one object written two ways is one key', () => {
		expect(inputsKey({ age: 40, salary: { b: 1, a: [2, { d: 1, c: 2 }] } })).toBe(
			inputsKey({ salary: { a: [2, { c: 2, d: 1 }], b: 1 }, age: 40 }),
		);
		expect(inputsKey({ age: 40 })).not.toBe(inputsKey({ age: 41 }));
		expect(inputsKey({ a: '1' })).not.toBe(inputsKey({ a: 1 }));
	});

	test('has no key for inputs it cannot write down, which are never cached', () => {
		expect(inputsKey({ n: 1n })).toBeUndefined();
		const loop: Record<string, unknown> = {};
		loop.self = loop;
		expect(inputsKey(loop)).toBeUndefined();
	});

	test('drops the oldest entry past its limit and replaces an entry written again as the newest', () => {
		const cache = createDerivationCache(2);
		cache.write('d', 'a', 1);
		cache.write('d', 'b', 2);
		cache.write('d', 'a', 3);
		cache.write('d', 'c', 4);
		expect(cache.read('d', 'a')).toEqual({ value: 3 });
		expect(cache.read('d', 'b')).toBeUndefined();
		expect(cache.read('d', 'c')).toEqual({ value: 4 });
		expect(cache.read('other', 'a')).toBeUndefined();
		cache.clear();
		expect(cache.read('d', 'a')).toBeUndefined();
	});

	test('keeps an answer that is undefined, which is no miss', () => {
		const cache = createDerivationCache();
		cache.write('d', 'a', undefined);
		expect(cache.read('d', 'a')).toEqual({ value: undefined });
	});
});
