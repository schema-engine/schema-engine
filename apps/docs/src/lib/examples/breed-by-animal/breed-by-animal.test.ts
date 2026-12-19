import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createFormRuntime } from '@schema-engine/forms';
import { runDerivation } from '@schema-engine/forms/testing';
import { breeds, fetchedBreedsForm, writtenBreedsForm } from './config';
import { BREEDS, breedsOf, fetchedBreeds, optionsBy } from './derivations';
import { BREEDS_ORIGIN, breedsServer } from './breeds-server.helper';
import { engine as reactEngine } from './breed-by-animal.react';
import { engine as radiantEngine } from './breed-by-animal.radiant';

const host = { focus: vi.fn(), sync: vi.fn() };

describe.each([
	['React', reactEngine],
	['Radiant', radiantEngine],
])('the breeds looked up in a table in the %s engine', (_renderer, engine) => {
	const config = engine.validateForm(breeds);
	const start = (defaults: Record<string, unknown> = {}) => {
		const runtime = createFormRuntime({ engine, config, defaults, host });
		runtime.mount();
		return runtime;
	};

	test('is a valid form whose breed select keeps the reference to the derivation', () => {
		expect(config.steps[0]?.elements[1]).toMatchObject({ $type: 'select', options: { $from: 'breeds-of' } });
	});

	test('has no breed to offer until the animal is chosen, and the breeds of the animal once it is', () => {
		const runtime = start();
		expect(runtime.getDerived('breeds-of')).toEqual({ status: 'idle', reason: 'absent' });
		runtime.container.setValue('animal', 'dog');
		expect(runtime.getDerived('breeds-of')).toEqual({ status: 'ready', value: BREEDS.dog });
		runtime.container.setValue('animal', 'cat');
		expect(runtime.getDerived('breeds-of')).toEqual({ status: 'ready', value: BREEDS.cat });
	});

	test('accepts a breed of the list and refuses one it does not hold, as a mismatch', async () => {
		const runtime = start({ animal: 'dog', breed: 'pug' });
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');
		runtime.container.setValue('breed', 'siamese');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
		expect(runtime.container.getSnapshot().errors.breed?.all).toEqual([
			{ type: 'valueMismatch', source: 'validation' },
		]);
	});

	test('keeps a breed the new list no longer holds, and refuses it until the list holds it again', async () => {
		const runtime = start({ animal: 'dog', breed: 'pug' });
		runtime.container.setValue('animal', 'cat');
		expect(runtime.container.getValue('breed')).toBe('pug');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
		runtime.container.setValue('animal', 'dog');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');
	});

	test('judges only the type of a breed where no list can be known, as the submission schema of a server does', () => {
		const schema = engine.submissionSchema(config)['~standard'];
		const issuesOf = (values: unknown) => (schema.validate(values) as { issues?: unknown[] }).issues;
		expect(issuesOf({ animal: 'dog', breed: 'siamese' })).toBeUndefined();
		expect(issuesOf({ animal: 'dog', breed: { not: 'a breed' } })).toBeDefined();
	});
});

describe.each([
	['React', reactEngine],
	['Radiant', radiantEngine],
])('the breeds written in the form in the %s engine', (_renderer, engine) => {
	const config = engine.validateForm(writtenBreedsForm);

	test('offers the list the document writes for the animal, and refuses a breed of another', async () => {
		const runtime = createFormRuntime({ engine, config, defaults: { animal: 'dog', breed: 'pug' }, host });
		runtime.mount();
		expect(runtime.getDerived('breeds-by-animal')).toEqual({ status: 'ready', value: BREEDS.dog });
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');
		runtime.container.setValue('animal', 'cat');
		expect(runtime.getDerived('breeds-by-animal')).toEqual({ status: 'ready', value: BREEDS.cat });
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
	});
});

describe('the derivations', () => {
	test('options-by reads the list of a text or a number, and none for a value it has no list of', () => {
		const lists = { dog: [{ value: 'pug', label: 'Pug' }], '2': [{ value: 'two', label: 'Two' }] };
		const listOf = (key: string | number) => runDerivation(optionsBy, { config: { lists }, inputs: { key } });
		expect(listOf('dog')).toEqual({ status: 'ready', value: lists.dog });
		expect(listOf(2)).toEqual({ status: 'ready', value: lists['2'] });
		expect(listOf('hamster')).toEqual({ status: 'ready', value: [] });
	});

	test('breeds-of looks the breeds of an animal up, and is idle for an animal it has none of', () => {
		expect(runDerivation(breedsOf, { config: {}, inputs: { animal: 'cat' } })).toEqual({
			status: 'ready',
			value: BREEDS.cat,
		});
		expect(runDerivation(breedsOf, { config: {}, inputs: { animal: 'hamster' } })).toMatchObject({
			status: 'idle',
			reason: 'invalid',
		});
	});

	test('fetched-breeds asks the server through the fetch it is given', async () => {
		const fetch = vi.fn(async () => new Response(JSON.stringify(BREEDS.dog)));
		const result = await runDerivation(fetchedBreeds, {
			config: { url: `${BREEDS_ORIGIN}/breeds` },
			inputs: { animal: 'dog' },
			fetch,
			origins: [BREEDS_ORIGIN],
		});
		expect(result).toEqual({ status: 'ready', value: BREEDS.dog });
		expect(fetch).toHaveBeenCalledWith(`${BREEDS_ORIGIN}/breeds?animal=dog`, expect.anything());
	});
});

describe.each([
	['React', reactEngine],
	['Radiant', radiantEngine],
])('the breeds asked of a server in the %s engine', (_renderer, engine) => {
	const config = engine.validateForm(fetchedBreedsForm);
	const start = (defaults: Record<string, unknown> = {}) => {
		const runtime = createFormRuntime({ engine, config, defaults, host });
		const stop = runtime.mount();
		return { runtime, stop };
	};

	beforeEach(() => {
		vi.useFakeTimers();
		breedsServer.latency = 200;
		breedsServer.outcome = 'ok';
		breedsServer.requests.length = 0;
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	test('is pending while the request is on its way, then ready with the breeds the server answered', async () => {
		const { runtime, stop } = start();
		runtime.container.setValue('animal', 'dog');
		expect(runtime.getDerived('fetched-breeds')).toEqual({ status: 'pending', value: undefined });
		await vi.advanceTimersByTimeAsync(300);
		expect(runtime.getDerived('fetched-breeds')).toEqual({ status: 'ready', value: BREEDS.dog });
		expect(breedsServer.requests).toEqual([{ animal: 'dog', aborted: false }]);
		stop();
	});

	test('keeps the last list while the next is on its way, and takes the next when it lands', async () => {
		const { runtime, stop } = start({ animal: 'dog' });
		runtime.getDerived('fetched-breeds');
		await vi.advanceTimersByTimeAsync(300);
		runtime.container.setValue('animal', 'cat');
		expect(runtime.getDerived('fetched-breeds')).toEqual({ status: 'pending', value: BREEDS.dog });
		await vi.advanceTimersByTimeAsync(300);
		expect(runtime.getDerived('fetched-breeds')).toEqual({ status: 'ready', value: BREEDS.cat });
		stop();
	});

	test('judges a breed by the list it holds, and waits for the list that is on its way', async () => {
		const { runtime, stop } = start({ animal: 'dog', breed: 'pug' });
		const checked = runtime.container.validate(['breed']);
		await vi.advanceTimersByTimeAsync(300);
		expect((await checked).outcome).toBe('passed');
		runtime.container.setValue('animal', 'cat');
		const refused = runtime.container.validate(['breed']);
		await vi.advanceTimersByTimeAsync(300);
		expect((await refused).outcome).toBe('invalid');
		expect(runtime.container.getValue('breed')).toBe('pug');
		stop();
	});

	test('drops the answer of a request that the next animal overtook', async () => {
		breedsServer.latency = 1000;
		const { runtime, stop } = start({ animal: 'dog' });
		runtime.getDerived('fetched-breeds');
		await vi.advanceTimersByTimeAsync(300);
		runtime.container.setValue('animal', 'cat');
		breedsServer.latency = 100;
		runtime.getDerived('fetched-breeds');
		await vi.advanceTimersByTimeAsync(400);
		expect(breedsServer.requests.map(({ aborted }) => aborted)).toEqual([true, false]);
		await vi.advanceTimersByTimeAsync(2000);
		expect(runtime.getDerived('fetched-breeds')).toEqual({ status: 'ready', value: BREEDS.cat });
		stop();
	});

	test('is an error with no text of the engine when the server fails, and recovers on the next animal', async () => {
		breedsServer.outcome = 'server-error';
		const { runtime, stop } = start({ animal: 'dog' });
		runtime.getDerived('fetched-breeds');
		await vi.advanceTimersByTimeAsync(300);
		const failed = runtime.getDerived('fetched-breeds');
		expect(failed).toMatchObject({
			status: 'error',
			issues: [{ type: 'derivationFailed', params: { reason: 'status', status: 500 } }],
		});
		expect(JSON.stringify(failed)).not.toContain('message');
		breedsServer.outcome = 'ok';
		runtime.container.setValue('animal', 'cat');
		runtime.getDerived('fetched-breeds');
		await vi.advanceTimersByTimeAsync(300);
		expect(runtime.getDerived('fetched-breeds')).toEqual({ status: 'ready', value: BREEDS.cat });
		stop();
	});
});
