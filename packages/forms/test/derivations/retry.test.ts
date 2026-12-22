import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';
import { createFormEngine } from '@/engine/create-form-engine';
import { documentElements } from './document-engine';
import { createFormRuntime } from '@/runtime';
import {
	answer,
	API,
	controlled,
	fakeServer,
	flush,
	projectionEntry,
	spyOnWarnings,
	start,
	type StartOptions,
} from './async-fixtures';
import { insuredSum, pensionProjection, yearsToRetirement } from './fixtures';

const { warn } = spyOnWarnings();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

const setup = (entry: object = projectionEntry, options: StartOptions = {}) => {
	const server = fakeServer();
	const form = start([entry], { fetch: server.fetch, defaults: { age: 40, salary: 1 }, ...options });
	return { ...server, ...form };
};

/** A form whose projection got a 503. */
async function failed(entry: object = projectionEntry, options: StartOptions = {}) {
	const form = setup(entry, options);
	form.runtime.getDerived('projection');
	await vi.advanceTimersByTimeAsync(1000);
	form.requests[0]?.respond(answer(0, 503));
	await flush();
	expect(form.runtime.getDerived('projection')).toMatchObject({ status: 'error' });
	return form;
}

describe('retryDerived', () => {
	test('asks a failed derivation again, keeping every value, and tells the subscribers', async () => {
		const { runtime, requests } = await failed();
		const seen: unknown[] = [];
		runtime.subscribe(() => seen.push(runtime.getDerived('projection')?.status));
		runtime.container.setValue('other', 'kept');
		seen.length = 0;

		runtime.retryDerived?.('projection');

		expect(seen).toEqual(['pending']);
		expect(runtime.getDerived('projection')).toEqual({ status: 'pending', value: undefined });
		expect(requests).toHaveLength(2);
		requests[1]?.respond(answer(7));
		await flush();
		expect(runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 7 } });
		expect(runtime.container.getValue('other')).toBe('kept');
		expect(runtime.container.getValue('age')).toBe(40);
	});

	test('keeps the last answer while pending', async () => {
		const { runtime, requests } = setup();
		runtime.getDerived('projection');
		requests[0]?.respond(answer(5));
		await flush();
		runtime.container.setValue('age', 41);
		runtime.getDerived('projection');
		requests[1]?.fail(new Error('down'));
		await flush();

		runtime.retryDerived?.('projection');

		expect(runtime.getDerived('projection')).toEqual({ status: 'pending', value: { monthlyPension: 5 } });
	});

	test('does not wait out the debounce', async () => {
		const { runtime, requests } = await failed({ ...projectionEntry, debounce: 500 });

		runtime.retryDerived?.('projection');

		expect(requests).toHaveLength(2);
	});

	test('asks once however often it is called, and a later change of the inputs wins', async () => {
		const { runtime, requests } = await failed();

		runtime.retryDerived?.('projection');
		runtime.retryDerived?.('projection');
		expect(requests).toHaveLength(2);
		runtime.container.setValue('age', 41);
		runtime.getDerived('projection');

		expect(requests[1]?.init.signal?.aborted).toBe(true);
	});

	test('does nothing for a derivation that is pending or ready, one never read, or an id the form does not list', async () => {
		const { runtime, requests } = setup();
		runtime.retryDerived?.('projection');
		expect(requests).toHaveLength(0);
		runtime.getDerived('projection');
		runtime.retryDerived?.('projection');
		expect(requests).toHaveLength(1);
		requests[0]?.respond(answer(5));
		await flush();
		const ready = runtime.getDerived('projection');
		const listener = vi.fn();
		runtime.subscribe(listener);

		runtime.retryDerived?.('projection');
		runtime.retryDerived?.('nothing');

		expect(runtime.getDerived('projection')).toBe(ready);
		expect(requests).toHaveLength(1);
		expect(listener).not.toHaveBeenCalled();
	});

	test('asks again for a derivation with no input', async () => {
		const countries = defineDerivation({
			$type: 'countries',
			metadata: { name: 'Countries' },
			schema: z.strictObject({}),
			input: z.strictObject({}),
			output: z.number(),
			async: true,
			derive: async ({ fetch }) => (await fetch('https://api.example.com/c')).json() as Promise<number>,
		});
		const server = fakeServer();
		const { runtime } = start([{ $type: 'countries', id: 'c', inputs: {} }], {
			registrations: [countries],
			fetch: server.fetch,
		});
		runtime.getDerived('c');
		server.requests[0]?.respond(new Response('', { status: 503 }));
		await flush();

		runtime.retryDerived?.('c');
		server.requests[1]?.respond(new Response('2'));
		await flush();

		expect(runtime.getDerived('c')).toEqual({ status: 'ready', value: 2 });
	});

	test('of a derivation that failed with what it reads asks for that one again', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start(
			[
				{ ...entry, debounce: 500 },
				{ $type: 'insured-sum', id: 'insured', inputs: { salary: 'salary', years: { $from: 'years-left' } } },
			],
			{ registrations: [registration, insuredSum], defaults: { age: 40, salary: 2 } },
		);
		runtime.getDerived('insured');
		await vi.advanceTimersByTimeAsync(500);
		calls[0]?.reject(new Error('down'));
		await flush();
		expect(runtime.getDerived('insured')).toMatchObject({ status: 'error' });

		runtime.retryDerived?.('insured');

		expect(calls).toHaveLength(2);
		expect(runtime.getDerived('insured')).toMatchObject({ status: 'pending' });
		calls[1]?.resolve(10);
		await flush();
		expect(runtime.getDerived('insured')).toEqual({ status: 'ready', value: 20 });
	});

	test('is what an action calls as context.form.retryDerived', async () => {
		const server = fakeServer();
		const actions = [
			{
				$type: 'retry',
				metadata: { name: 'retry' },
				schema: z.object({}),
				execute: (context: { form: { retryDerived?: (id: string) => void } }) => {
					context.form.retryDerived?.('projection');
					return { success: true };
				},
			},
		];
		const engine = createFormEngine({
			elements: documentElements,
			actions: actions as never,
			derivations: [pensionProjection],
			fetch: server.fetch,
			derivationOrigins: [API],
		});
		const config = engine.validateForm({
			id: 'retry-action',
			derivations: [projectionEntry],
			actions: [{ $type: 'retry', id: 'again', triggers: ['form_change'] }],
			steps: [
				{
					id: 'one',
					title: 'One',
					elements: [
						{ $type: 'number', name: 'age' },
						{ $type: 'number', name: 'salary' },
						{ $type: 'input', name: 'other' },
					],
				},
			],
		} as never);
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { age: 40, salary: 1 },
			host: { focus: vi.fn() },
		});
		runtime.mount();
		runtime.getDerived('projection');
		server.requests[0]?.respond(answer(0, 503));
		await flush();

		runtime.container.setValue('other', 'x');
		await flush();

		expect(server.requests).toHaveLength(2);
	});

	test('is not what submit does by itself', async () => {
		const { runtime, requests } = await failed(projectionEntry, {
			registrations: [pensionProjection, yearsToRetirement],
		});

		await runtime.submit();
		await runtime.container.validate();

		expect(requests).toHaveLength(1);
	});
});
