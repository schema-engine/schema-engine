import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import { standardSchema } from '@schema-engine/registry';
import { createFormEngine } from '@/engine/create-form-engine';
import { logger } from '@/lib/logger';
import { createFormRuntime } from '@/runtime';
import { animal, choiceElements, controlledBreeds } from '../bindable/options';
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

test('an element schema that throws for the list an answer gave is reported, and leaves no unhandled rejection', async () => {
	const { calls, registration, entry } = controlledBreeds();
	const engine = createFormEngine({
		derivations: [registration],
		elements: choiceElements.map((element) =>
			element.$type === 'radio'
				? {
						...element,
						schema: standardSchema((value) => {
							if (Array.isArray((value as { options?: unknown }).options)) throw boom;
							return { value };
						}),
					}
				: element,
		),
	});
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm({
			id: 'throwing-schema',
			derivations: [entry],
			steps: [
				{
					id: 'pet',
					title: 'Pet',
					elements: [animal, { $type: 'radio', id: 'breed', name: 'breed', options: { $from: 'breeds' } }],
				},
			],
		}),
		defaults: { animal: 'dog' },
		host: { focus: vi.fn() },
	});
	runtime.mount();
	const other = vi.fn();
	runtime.subscribe(other);

	calls[0]?.resolve();
	await flush();

	expect(runtime.getDerived('breeds')).toMatchObject({ status: 'ready' });
	expect(other).toHaveBeenCalled();
	expect(error).toHaveBeenCalledWith(expect.any(String), boom);
});
