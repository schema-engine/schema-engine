import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createFormRuntime, resolveBoundProps } from '@schema-engine/forms';
import { runDerivation } from '@schema-engine/forms/testing';
import { quote } from './config';
import { insuredSum, pensionProjection, yearsLeft } from './derivations';
import { engine as reactEngine } from './derived-content.react';
import { engine as radiantEngine } from './derived-content.radiant';
import { PROJECTION_ORIGIN, projectionAnswer, projectionServer } from './projection-server.helper';
import { quotes, type Quote } from './quote';

const host = { focus: vi.fn(), sync: vi.fn() };

describe.each([
	['React', reactEngine],
	['Radiant', radiantEngine],
])('the pension quote in the %s engine', (_renderer, engine) => {
	const config = engine.validateForm(quote);

	test('is a valid form whose three derivations are each read by an element or another derivation', () => {
		expect(config.derivations?.map(({ id }) => id)).toEqual(['years-left', 'insured-sum', 'projection']);
	});

	test('has no result until its inputs are filled in', () => {
		const runtime = createFormRuntime({ engine, config, host });
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'absent' });
		expect(runtime.getDerived('insured-sum')).toEqual({ status: 'idle', reason: 'absent' });
	});

	test('works out the years left, and the insured sum from them, as the visitor types', () => {
		const runtime = createFormRuntime({ engine, config, host });
		runtime.container.setValue('age', '45');
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 20 });
		expect(runtime.container.getValue('years')).toBe(20);
		expect(runtime.getDerived('insured-sum')).toEqual({ status: 'idle', reason: 'absent' });
		runtime.container.setValue('salary', '40000');
		expect(runtime.getDerived('insured-sum')).toEqual({ status: 'ready', value: 400_000 });
		runtime.container.setValue('age', '70');
		expect(runtime.getDerived('insured-sum')).toEqual({ status: 'ready', value: 0 });
	});

	test('keeps the years the visitor chose, insures those, and gives the suggestion back on a reset', () => {
		const runtime = createFormRuntime({ engine, config, host });
		const years = () => [runtime.container.getValue('years'), runtime.container.getSnapshot().dirty.years];
		runtime.container.setValue('age', '45');
		runtime.container.setValue('salary', '40000');
		runtime.container.setValue('years', 10);
		runtime.container.setValue('age', '50');
		expect(years()).toEqual([10, true]);
		expect(runtime.container.getValue('insured')).toBe(200_000);
		runtime.container.reset();
		runtime.container.setValue('age', '50');
		runtime.container.setValue('salary', '40000');
		expect(years()).toEqual([15, undefined]);
		expect(runtime.container.getValue('insured')).toBe(300_000);
	});

	test('is read by the report_quote action through context.form.getDerived', async () => {
		const runtime = createFormRuntime({ engine, config, host });
		runtime.mount();
		const seen: Quote[] = [];
		const record = (event: Event) => seen.push((event as CustomEvent<Quote>).detail);
		quotes.addEventListener('quote', record);
		runtime.container.setValue('age', '55');
		runtime.container.setValue('salary', '30000');
		await vi.waitFor(() => expect(seen.at(-1)).toEqual({ insured: 150_000 }));
		quotes.removeEventListener('quote', record);
	});
});

describe.each([
	['React', reactEngine],
	['Radiant', radiantEngine],
])('the elements bound to a result in the %s engine', (_renderer, engine) => {
	const config = engine.validateForm(quote);
	const [, , , , monthly, chart] = config.steps[0]!.elements as unknown as Array<Record<string, unknown>>;

	test('show nothing wrong until the results have an answer', () => {
		const runtime = createFormRuntime({ engine, config, host });
		const props = (element: Record<string, unknown>) => resolveBoundProps(engine, element, runtime.getDerived);
		expect(props(monthly!)).toMatchObject({ value: undefined, derived: { value: { status: 'idle' } } });
		expect(props(chart!)).toMatchObject({ data: undefined, derived: { data: { status: 'idle' } } });
	});

	test('take a member of the projection by its path once it answers', async () => {
		vi.useFakeTimers();
		projectionServer.latency = 200;
		projectionServer.outcome = 'ok';
		const runtime = createFormRuntime({ engine, config, host });
		const stop = runtime.mount();
		const props = (element: Record<string, unknown>) => resolveBoundProps(engine, element, runtime.getDerived);
		fillIn(runtime, '45', '40000');
		expect(props(monthly!)).toMatchObject({ derived: { value: { status: 'pending' } } });
		await vi.advanceTimersByTimeAsync(600);
		const answer = projectionAnswer({ age: 45, salary: 40000 });
		expect(props(monthly!)).toMatchObject({
			value: answer.monthlyPension,
			derived: { value: { status: 'ready' } },
		});
		expect(props(chart!)).toMatchObject({ data: answer.series, derived: { data: { status: 'ready' } } });
		stop();
		vi.useRealTimers();
	});

	test('are errors for the failed projection, and say so without a value', async () => {
		vi.useFakeTimers();
		projectionServer.outcome = 'server-error';
		const runtime = createFormRuntime({ engine, config, host });
		const stop = runtime.mount();
		fillIn(runtime, '45', '40000');
		await vi.advanceTimersByTimeAsync(600);
		expect(resolveBoundProps(engine, chart!, runtime.getDerived)).toMatchObject({
			derived: { data: { status: 'error', issues: [{ type: 'derivationFailed' }] } },
		});
		stop();
		projectionServer.outcome = 'ok';
		vi.useRealTimers();
	});
});

describe('the derivations', () => {
	test('years-left never goes below zero', () => {
		expect(runDerivation(yearsLeft, { config: { retirementAge: 65 }, inputs: { age: '70' } })).toEqual({
			status: 'ready',
			value: 0,
		});
	});

	test('insured-sum shares the salary over the years left', () => {
		expect(runDerivation(insuredSum, { config: { share: 0.5 }, inputs: { salary: '40000', years: 20 } })).toEqual({
			status: 'ready',
			value: 400_000,
		});
	});

	test('text that is not a whole number is a result that says so, not a throw', () => {
		expect(runDerivation(yearsLeft, { config: { retirementAge: 65 }, inputs: { age: '4a' } })).toMatchObject({
			status: 'idle',
			reason: 'invalid',
			issues: [{ type: 'inputMismatch', params: { path: 'age' } }],
		});
	});
});

/** Types an age and a salary and reads the projection, which starts its wait for quiet. */
const fillIn = (runtime: ReturnType<typeof createFormRuntime>, age: string, salary: string) => {
	runtime.container.setValue('age', age);
	runtime.container.setValue('salary', salary);
	runtime.getDerived('projection');
};

describe.each([
	['React', reactEngine],
	['Radiant', radiantEngine],
])('the projection in the %s engine', (_renderer, engine) => {
	const config = engine.validateForm(quote);

	const start = () => {
		const runtime = createFormRuntime({ engine, config, host });
		const stop = runtime.mount();
		return { runtime, stop };
	};

	beforeEach(() => {
		vi.useFakeTimers();
		projectionServer.latency = 200;
		projectionServer.outcome = 'ok';
		projectionServer.requests.length = 0;
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	test('is pending while the request is on its way, then ready, and tells the runtime when it settles', async () => {
		const { runtime, stop } = start();
		const listener = vi.fn();
		runtime.subscribe(listener);
		fillIn(runtime, '45', '40000');
		expect(runtime.getDerived('projection')).toEqual({ status: 'pending', value: undefined });
		expect(projectionServer.requests).toHaveLength(0);

		await vi.advanceTimersByTimeAsync(300);
		expect(runtime.getDerived('projection')).toEqual({ status: 'pending', value: undefined });
		expect(projectionServer.requests).toHaveLength(1);
		expect(projectionServer.requests[0]).toMatchObject({
			url: `${PROJECTION_ORIGIN}/pension/projection`,
			body: { age: 45, salary: 40000 },
		});

		listener.mockClear();
		await vi.advanceTimersByTimeAsync(200);
		expect(listener).toHaveBeenCalled();
		expect(runtime.getDerived('projection')).toEqual({
			status: 'ready',
			value: projectionAnswer({ age: 45, salary: 40000 }),
		});
		stop();
	});

	test('keeps the last answer while a new one is on its way', async () => {
		const { runtime, stop } = start();
		fillIn(runtime, '45', '40000');
		await vi.advanceTimersByTimeAsync(500);
		runtime.container.setValue('salary', '50000');
		runtime.getDerived('projection');
		await vi.advanceTimersByTimeAsync(300);
		expect(runtime.getDerived('projection')).toEqual({
			status: 'pending',
			value: projectionAnswer({ age: 45, salary: 40000 }),
		});
		await vi.advanceTimersByTimeAsync(200);
		expect(runtime.getDerived('projection')).toEqual({
			status: 'ready',
			value: projectionAnswer({ age: 45, salary: 50000 }),
		});
		stop();
	});

	test('drops the answer of a request that newer inputs overtook', async () => {
		projectionServer.latency = 1000;
		const { runtime, stop } = start();
		fillIn(runtime, '45', '40000');
		await vi.advanceTimersByTimeAsync(300);
		runtime.container.setValue('salary', '50000');
		projectionServer.latency = 100;
		runtime.getDerived('projection');
		await vi.advanceTimersByTimeAsync(400);
		expect(projectionServer.requests.map(({ aborted }) => aborted)).toEqual([true, false]);
		expect(runtime.getDerived('projection')).toEqual({
			status: 'ready',
			value: projectionAnswer({ age: 45, salary: 50000 }),
		});
		await vi.advanceTimersByTimeAsync(2000);
		expect(runtime.getDerived('projection')).toEqual({
			status: 'ready',
			value: projectionAnswer({ age: 45, salary: 50000 }),
		});
		stop();
	});

	test('is an error that says derivationFailed for a response that is not 2xx, and recovers on the next inputs', async () => {
		projectionServer.outcome = 'server-error';
		const { runtime, stop } = start();
		fillIn(runtime, '45', '40000');
		await vi.advanceTimersByTimeAsync(500);
		expect(runtime.getDerived('projection')).toMatchObject({
			status: 'error',
			issues: [{ type: 'derivationFailed', params: { reason: 'status', status: 500 } }],
		});
		projectionServer.outcome = 'ok';
		runtime.container.setValue('salary', '50000');
		runtime.getDerived('projection');
		await vi.advanceTimersByTimeAsync(500);
		expect(runtime.getDerived('projection')).toMatchObject({ status: 'ready' });
		stop();
	});

	test('is ready from the cache, with no request, when the inputs go back to ones it was asked', async () => {
		const { runtime, stop } = start();
		fillIn(runtime, '45', '40000');
		await vi.advanceTimersByTimeAsync(500);
		runtime.container.setValue('salary', '50000');
		runtime.getDerived('projection');
		await vi.advanceTimersByTimeAsync(500);
		expect(projectionServer.requests).toHaveLength(2);
		runtime.container.setValue('salary', '40000');
		expect(runtime.getDerived('projection')).toEqual({
			status: 'ready',
			value: projectionAnswer({ age: 45, salary: 40000 }),
		});
		await vi.advanceTimersByTimeAsync(1000);
		expect(projectionServer.requests).toHaveLength(2);
		stop();
	});

	test('refuses an origin the engine does not list, and sends nothing', async () => {
		const unlisted = engine.validateForm({
			...quote,
			derivations: quote.derivations?.map((entry) =>
				entry.id === 'projection'
					? { ...entry, url: 'https://unlisted.example.org/pension/projection' }
					: entry,
			),
		});
		const runtime = createFormRuntime({ engine, config: unlisted, host });
		const stop = runtime.mount();
		fillIn(runtime, '45', '40000');
		await vi.advanceTimersByTimeAsync(500);
		expect(runtime.getDerived('projection')).toMatchObject({
			status: 'error',
			issues: [{ type: 'originRefused' }],
		});
		expect(projectionServer.requests).toHaveLength(0);
		stop();
	});
});

describe('the projection derivation', () => {
	test('asks the server through the fetch it is given, with the inputs as the body', async () => {
		const fetch = vi.fn(async () => new Response(JSON.stringify(projectionAnswer({ age: 45, salary: 40000 }))));
		const result = await runDerivation(pensionProjection, {
			config: { url: `${PROJECTION_ORIGIN}/pension/projection` },
			inputs: { age: '45', salary: '40000' },
			fetch,
			origins: [PROJECTION_ORIGIN],
		});
		expect(result).toEqual({ status: 'ready', value: projectionAnswer({ age: 45, salary: 40000 }) });
		expect(fetch).toHaveBeenCalledOnce();
	});

	test('is an error that says originRefused when the url is on an origin the test does not list', async () => {
		const fetch = vi.fn(async () => new Response('{}'));
		const result = await runDerivation(pensionProjection, {
			config: { url: 'https://unlisted.example.org/pension/projection' },
			inputs: { age: '45', salary: '40000' },
			fetch,
		});
		expect(result).toMatchObject({ status: 'error', issues: [{ type: 'originRefused' }] });
		expect(fetch).not.toHaveBeenCalled();
	});
});
