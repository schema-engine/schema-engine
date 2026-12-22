import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import { logger } from '@/lib/logger';
import { createFormRuntime } from '@/runtime';
import { controlled, flush, start } from './async-fixtures';

let error: MockInstance<typeof logger.error>;

beforeEach(() => {
	vi.useFakeTimers();
	error = vi.spyOn(logger, 'error').mockImplementation(() => logger);
});
afterEach(() => {
	vi.useRealTimers();
	error.mockRestore();
});

const boundDefault = { $type: 'number', name: 'left', defaultValue: { $from: 'years-left' } };

/** A mounted form whose field `left` takes its default from a derivation the test settles. */
function setup(options: { onChange?: (values: Readonly<Record<string, unknown>>) => void } = {}) {
	const { calls, registration, entry } = controlled();
	const { engine, runtime } = start([entry], {
		registrations: [registration],
		elements: [{ $type: 'number', name: 'age' }, boundDefault],
		defaults: { age: 40 },
		mounted: false,
	});
	const form = createFormRuntime({
		engine,
		config: runtime.config,
		defaults: { age: 40 },
		host: { focus: vi.fn() },
		onChange: options.onChange,
	});
	form.mount();
	return { calls, runtime: form };
}

/** Whether `promise` has settled once every queued continuation ran. */
async function settled<T>(promise: Promise<T>): Promise<T | 'still waiting'> {
	let result: T | 'still waiting' = 'still waiting';
	void promise.then((value) => {
		result = value;
	});
	await flush();
	return result;
}

const boom = new Error('boom');

describe('a listener that throws when an asynchronous answer lands', () => {
	test('of the runtime leaves no check waiting, is reported, and the other listeners still hear', async () => {
		const { calls, runtime } = setup();
		const check = runtime.container.validate();
		runtime.subscribe(() => {
			throw boom;
		});
		const other = vi.fn();
		runtime.subscribe(other);

		calls[0]?.resolve(25);

		expect(await settled(check)).toMatchObject({ outcome: 'passed' });
		expect(other).toHaveBeenCalled();
		expect(error).toHaveBeenCalledWith(expect.stringContaining('subscriber'), boom);
	});

	test('of the container leaves no check waiting and is reported', async () => {
		const { calls, runtime } = setup();
		const check = runtime.container.validate();
		let thrown = false;
		runtime.container.subscribe(() => {
			if (thrown) return;
			thrown = true;
			throw boom;
		});

		calls[0]?.resolve(25);

		expect(await settled(check)).toMatchObject({ outcome: 'passed' });
		expect(runtime.container.getValue('left')).toBe(25);
		expect(error).toHaveBeenCalledWith(expect.any(String), boom);
	});

	test('as the onChange of the application is reported, and the form still submits', async () => {
		const { calls, runtime } = setup({
			onChange: () => {
				throw boom;
			},
		});
		const submitted = runtime.submit();

		calls[0]?.resolve(25);

		expect(await settled(submitted)).toBe('submitted');
		expect(error).toHaveBeenCalledWith(expect.stringContaining('onChange'), boom);
	});
});
