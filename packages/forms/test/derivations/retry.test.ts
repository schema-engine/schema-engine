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
import { startAsyncBound } from './bound-default-fixtures';
import { choiceElements, controlledBreeds } from '../bindable/options';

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

/** A mounted form that read `insured`, which reads `years-left`, whose answers the test gives. */
const chained = () => {
	const { calls, registration, entry } = controlled();
	const started = start(
		[
			entry,
			{
				$type: 'insured-sum',
				id: 'insured',
				inputs: { salary: 'salary', years: { $from: 'years-left' } },
			},
		],
		{ registrations: [registration, insuredSum], defaults: { age: 40, salary: 2 } },
	);
	started.runtime.getDerived('insured');
	return { ...started, calls };
};

/** An insured sum over the salary and the years left. */
const middle = (id: string) => ({
	$type: 'insured-sum',
	id,
	inputs: { salary: 'salary', years: { $from: 'years-left' } },
});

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

	test('is not what submit or validate does by itself, for a field that takes its default from the failed one', async () => {
		const { runtime, calls } = startAsyncBound({ defaults: { age: 40 } });
		calls[0]?.reject(new Error('down'));
		await flush();

		expect(await runtime.container.validate(['years'])).toMatchObject({ outcome: 'passed' });
		expect(await runtime.submit()).toBe('submitted');

		expect(calls).toHaveLength(1);
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'error' });
	});

	describe('goes by what the derivation is now, not by when it was last read', () => {
		test('asks again when what it reads failed since', async () => {
			const { runtime, calls } = chained();
			calls[0]?.reject(new Error('down'));
			await flush();

			runtime.retryDerived?.('insured');

			expect(calls).toHaveLength(2);
			expect(runtime.getDerived('insured')).toMatchObject({ status: 'pending' });
		});

		test('asks nothing when an input it needs was cleared since', async () => {
			const { runtime, calls } = chained();
			calls[0]?.reject(new Error('down'));
			await flush();
			expect(runtime.getDerived('insured')).toMatchObject({ status: 'error' });
			runtime.container.setValue('salary', undefined);
			const listener = vi.fn();
			runtime.subscribe(listener);

			runtime.retryDerived?.('insured');

			expect(calls).toHaveLength(1);
			expect(listener).not.toHaveBeenCalled();
			expect(runtime.getDerived('insured')).toMatchObject({ status: 'idle', reason: 'absent' });
			expect(runtime.getDerived('years-left')).toMatchObject({ status: 'error' });
		});
	});

	test('asks a derivation that several failed ones read only once', () => {
		const derive = vi.fn((): number => {
			throw new Error('down');
		});
		const broken = defineDerivation({ ...yearsToRetirement, $type: 'broken', derive });
		const { runtime } = start(
			[
				{ $type: 'broken', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } },
				middle('left'),
				middle('right'),
				{ $type: 'insured-sum', id: 'top', inputs: { salary: { $from: 'left' }, years: { $from: 'right' } } },
			],
			{ registrations: [broken, insuredSum], defaults: { age: 40, salary: 2 } },
		);
		expect(runtime.getDerived('top')).toMatchObject({ status: 'error' });
		derive.mockClear();

		runtime.retryDerived?.('top');

		expect(derive).toHaveBeenCalledTimes(1);
		expect(runtime.getDerived('top')).toMatchObject({ status: 'error' });
	});

	test('waits for the call in flight of a derive that ignores its signal, then asks for the inputs of now', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		calls[0]?.reject(new Error('down'));
		await flush();
		runtime.retryDerived?.('years-left');
		runtime.container.setValue('age', 41);
		runtime.getDerived('years-left');
		expect(calls).toHaveLength(2);

		calls[1]?.resolve(99);
		await flush();

		expect(calls.map(({ age }) => age)).toEqual([40, 40, 41]);
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'pending' });
	});

	test('is given up by a reset and by an unmount, whose late answer changes nothing', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime, stop } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		calls[0]?.reject(new Error('down'));
		await flush();
		runtime.retryDerived?.('years-left');

		runtime.container.reset();
		expect(calls[1]?.signal.aborted).toBe(true);
		calls[1]?.resolve(99);
		await flush();
		expect(runtime.getDerived('years-left')).toEqual({ status: 'pending', value: undefined });
		calls[2]?.reject(new Error('down'));
		await flush();
		runtime.retryDerived?.('years-left');
		stop();
		calls[3]?.resolve(99);
		await flush();

		expect(calls[3]?.signal.aborted).toBe(true);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'unmounted' });
	});

	test('lets a form submit whose required select had no options, keeping the other fields', async () => {
		const { calls, registration, entry } = controlledBreeds();
		const engine = createFormEngine({ elements: choiceElements, derivations: [registration] });
		const config = engine.validateForm({
			id: 'retry-select',
			derivations: [entry],
			steps: [
				{
					id: 'pet',
					title: 'Pet',
					elements: [
						{ $type: 'input', name: 'animal', label: 'Animal' },
						{ $type: 'input', name: 'owner', label: 'Owner' },
						{
							$type: 'select',
							id: 'breed',
							name: 'breed',
							label: 'Breed',
							options: { $from: 'breeds' },
							rules: [{ $type: 'required' }],
						},
					],
				},
			],
		});
		const onSubmit = vi.fn();
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { animal: 'dog', breed: 'lab' },
			host: { focus: vi.fn() },
			onSubmit,
		});
		runtime.mount();
		runtime.getDerived('breeds');
		calls[0]?.reject(new Error('down'));
		await flush();
		runtime.container.setValue('owner', 'Ada');
		expect(await runtime.submit()).toBe('invalid');
		expect(calls).toHaveLength(1);

		runtime.retryDerived?.('breeds');
		const submitted = runtime.submit();
		await flush();
		expect(onSubmit).not.toHaveBeenCalled();
		calls[1]?.resolve();

		expect(await submitted).toBe('submitted');
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'dog', owner: 'Ada', breed: 'lab' });
	});

	test('gives a field its bound default once the answer lands, and a submit waits for it', async () => {
		const { runtime, calls, value, onSubmit } = startAsyncBound({ defaults: { age: 40 } });
		calls[0]?.reject(new Error('down'));
		await flush();

		runtime.retryDerived?.('years-left');
		const submitted = runtime.submit();
		await flush();
		expect(onSubmit).not.toHaveBeenCalled();
		calls[1]?.resolve(25);

		expect(await submitted).toBe('submitted');
		expect(value('years')).toBe(25);
		expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ years: 25 });
	});

	test('is not needed after a reset or a new mount, which ask again', async () => {
		const { runtime, requests, stop } = await failed();
		runtime.container.reset();
		runtime.getDerived('projection');
		expect(requests).toHaveLength(2);
		requests[1]?.respond(answer(0, 503));
		await flush();
		stop();
		runtime.mount();

		runtime.getDerived('projection');

		expect(requests).toHaveLength(3);
	});
});
