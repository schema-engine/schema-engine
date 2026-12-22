import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FormFetch } from '@/lib/form-fetch';
import { createFetchProbe } from '../lib/fetch-probe';
import { createFormRuntime } from '@/runtime';
import { createRuntimeContainer } from '@/state-container/create-form-state-container';
import { ValidationSuperseded } from '@/schemas/validation/errors';
import { createValidationContext } from '@/schemas/validation/utils';
import { createDefaultValidationRegistry } from '@/schemas/validation/validation-registry';
import * as z from 'zod/mini';
import { createDebounceScope } from '@/lib/debounce';
import { asyncRuleEngine, asyncRuleForm } from '../lib/async-rule-form';

describe('the signal of a validation scope', () => {
	test('a scope built by hand has none, and the rule still asks and answers', async () => {
		const probe = createFetchProbe();
		const registry = createDefaultValidationRegistry([], { fetch: probe.fetch });
		const schema = registry.createSchema({ $type: 'async', url: '/check' }, createValidationContext());

		const parsing = schema.safeParseAsync('ada');
		await expect.poll(() => probe.calls.length).toBe(1);
		expect(probe.calls[0].signal).toBeUndefined();
		probe.calls[0].answer({ valid: true });

		await expect(parsing).resolves.toMatchObject({ success: true });
	});

	test('ends the request of a rule, though the request function ignores it', async () => {
		const probe = createFetchProbe();
		const registry = createDefaultValidationRegistry([], { fetch: probe.fetch });
		const controller = new AbortController();
		const schema = registry.createSchema(
			{ $type: 'async', url: '/check' },
			createValidationContext({ signal: controller.signal }),
		);

		const parsing = schema.safeParseAsync('ada');
		await expect.poll(() => probe.calls.length).toBe(1);
		expect(probe.calls[0].signal?.aborted).toBe(false);
		controller.abort();

		await expect(parsing).rejects.toBeInstanceOf(ValidationSuperseded);
		expect(probe.calls[0].signal?.aborted).toBe(true);
	});
});

const setup = (rule: Record<string, unknown> = {}) => {
	const probe = createFetchProbe();
	const engine = asyncRuleEngine({ fetch: probe.fetch });
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm(asyncRuleForm([{ url: '/check', disableCache: true, ...rule }])),
		host: { focus: () => {} },
	});
	const stop = runtime.mount();
	return { probe, runtime, stop };
};

describe('a check that is overtaken', () => {
	test('by a newer check of the same field ends its request, and only its request', async () => {
		const { probe, runtime, stop } = setup();
		runtime.container.setValue('handle', 'first');
		const older = runtime.container.validate(['handle']);
		await expect.poll(() => probe.calls.length).toBe(1);

		runtime.container.setValue('handle', 'second');
		const newer = runtime.container.validate(['handle']);
		await expect.poll(() => probe.calls.length).toBe(2);

		expect(probe.calls[0].signal?.aborted).toBe(true);
		expect(probe.calls[1].signal?.aborted).toBe(false);
		probe.answerAll({ valid: true });
		await expect(newer).resolves.toMatchObject({ outcome: 'passed' });
		await older;
		stop();
	});

	test('is not one that has finished: a newer check of the field leaves its signal as it was', async () => {
		const { probe, runtime, stop } = setup();
		runtime.container.setValue('handle', 'first');
		const older = runtime.container.validate(['handle']);
		await expect.poll(() => probe.calls.length).toBe(1);
		probe.answerAll({ valid: true });
		await older;

		// The field was validated, so writing it starts the newer check.
		runtime.container.setValue('handle', 'second');
		await expect.poll(() => probe.calls.length).toBe(2);

		expect(probe.calls[0].signal?.aborted).toBe(false);
		probe.answerAll({ valid: true });
		stop();
	});

	test('by a reset ends its request', async () => {
		const { probe, runtime, stop } = setup();
		runtime.container.setValue('handle', 'first');
		const checking = runtime.container.validate(['handle']);
		await expect.poll(() => probe.calls.length).toBe(1);

		runtime.container.reset();

		expect(probe.calls[0].signal?.aborted).toBe(true);
		await expect(checking).resolves.toMatchObject({ outcome: 'overtaken' });
		stop();
	});

	test('by an unmount ends its request', async () => {
		const { probe, runtime, stop } = setup();
		runtime.container.setValue('handle', 'first');
		const checking = runtime.container.validate(['handle']);
		await expect.poll(() => probe.calls.length).toBe(1);

		stop();

		expect(probe.calls[0].signal?.aborted).toBe(true);
		await expect(checking).resolves.toMatchObject({ outcome: 'overtaken' });
		expect(probe.calls).toHaveLength(1);
	});

	test('does not end the request of a check that starts after a reset', async () => {
		const { probe, runtime, stop } = setup();
		runtime.container.reset();
		runtime.container.setValue('handle', 'first');
		const checking = runtime.container.validate(['handle']);
		await expect.poll(() => probe.calls.length).toBe(1);

		expect(probe.calls[0].signal?.aborted).toBe(false);
		probe.calls[0].answer({ valid: true });
		await expect(checking).resolves.toMatchObject({ outcome: 'passed' });
		stop();
	});
});

const parseWith = (
	fetch: FormFetch,
	debounceScope: ReturnType<typeof createDebounceScope>,
	controller: AbortController,
	value: string,
) =>
	createDefaultValidationRegistry([], { fetch })
		.createSchema(
			{ $type: 'async', url: '/check', debounce: 300, disableCache: true },
			createValidationContext({ fieldPath: 'handle', debounceScope, signal: controller.signal }),
		)
		.safeParseAsync(value);

describe('a check that records nothing', () => {
	test('keeps its request across a reset and answers for the state it started from', async () => {
		const { probe, runtime, stop } = setup();
		runtime.container.setValue('handle', 'first');
		const checking = runtime.container.checkValidity(['handle']);
		await expect.poll(() => probe.calls.length).toBe(1);

		runtime.container.reset();

		expect(probe.calls[0].signal?.aborted).toBe(false);
		probe.calls[0].answer({ valid: true });
		await expect(checking).resolves.toBe(true);
		stop();
	});

	test('ends its request when the runtime unmounts', async () => {
		const { probe, runtime, stop } = setup();
		runtime.container.setValue('handle', 'first');
		const checking = runtime.container.checkValidity(['handle']);
		await expect.poll(() => probe.calls.length).toBe(1);

		stop();

		expect(probe.calls[0].signal?.aborted).toBe(true);
		await expect(checking).resolves.toBe(false);
	});
});

describe('a check that waits for derived defaults when the runtime unmounts', () => {
	test('makes no request and is overtaken', async () => {
		const probe = createFetchProbe();
		const engine = asyncRuleEngine({ fetch: probe.fetch });
		const { container, internals } = createRuntimeContainer({
			config: engine.validateForm(asyncRuleForm([{ url: '/check', disableCache: true }])),
			registry: engine.validations,
		});
		let release: () => void = () => {};
		let waiting: Promise<void> | undefined = new Promise<void>((resolve) => {
			release = resolve;
		});
		internals.bind({
			follow: () => {},
			reset: () => undefined,
			settle: () => {
				const pending = waiting;
				waiting = undefined;
				return pending;
			},
			written: () => undefined,
		});
		container.setValue('handle', 'first');
		const checking = container.validate(['handle']);

		internals.abortChecks();
		release();

		await expect(checking).resolves.toMatchObject({ outcome: 'overtaken' });
		expect(probe.calls).toHaveLength(0);
	});
});

describe('a debounced request that checks share', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	test('is not ended when the check that replaced it is overtaken, for the older one still waits', async () => {
		const probe = createFetchProbe();
		const scope = createDebounceScope();
		const older = new AbortController();
		const newer = new AbortController();
		const first = parseWith(probe.fetch, scope, older, 'ada');
		await vi.advanceTimersByTimeAsync(100);
		const second = parseWith(probe.fetch, scope, newer, 'ada');
		const settled = Promise.allSettled([first, second]);
		await vi.advanceTimersByTimeAsync(300);
		expect(probe.calls).toHaveLength(1);

		newer.abort();
		expect(probe.calls[0].signal?.aborted).toBe(false);
		probe.calls[0].answer({ valid: true });

		const results = await settled;
		expect(results).toMatchObject([
			{ status: 'fulfilled', value: { success: true } },
			{ status: 'fulfilled', value: { success: true } },
		]);
	});

	test('is not ended when the check that started it is overtaken while the one that replaced it waits', async () => {
		const probe = createFetchProbe();
		const scope = createDebounceScope();
		const older = new AbortController();
		const newer = new AbortController();
		const first = parseWith(probe.fetch, scope, older, 'ada');
		const second = parseWith(probe.fetch, scope, newer, 'ada');
		older.abort();
		await vi.advanceTimersByTimeAsync(300);
		expect(probe.calls).toHaveLength(1);
		expect(probe.calls[0].signal?.aborted).toBe(false);
		probe.calls[0].answer({ valid: true });

		await expect(second).resolves.toMatchObject({ success: true });
		await first.catch(() => undefined);
	});

	test('is ended once every check waiting for it is overtaken', async () => {
		const probe = createFetchProbe();
		const scope = createDebounceScope();
		const older = new AbortController();
		const newer = new AbortController();
		const first = parseWith(probe.fetch, scope, older, 'ada');
		const second = parseWith(probe.fetch, scope, newer, 'ada');
		const settled = Promise.allSettled([first, second]);
		await vi.advanceTimersByTimeAsync(300);
		expect(probe.calls).toHaveLength(1);

		older.abort();
		expect(probe.calls[0].signal?.aborted).toBe(false);
		newer.abort();
		expect(probe.calls[0].signal?.aborted).toBe(true);

		const results = await settled;
		expect(results.map(({ status }) => status)).toEqual(['rejected', 'rejected']);
		expect(
			results.every((result) => result.status === 'rejected' && result.reason instanceof ValidationSuperseded),
		).toBe(true);
	});
});

describe('a form with only synchronous rules', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	const syncForm = {
		id: 'sync',
		steps: [
			{
				id: 'one',
				title: 'One',
				elements: [
					{
						$type: 'input',
						name: 'handle',
						rules: [{ $type: 'required' }, { $type: 'minLength', value: 3 }],
					},
				],
			},
		],
	};

	test('never joins signals: it validates, submits and resets with AbortSignal.any unavailable', async () => {
		const any = vi.spyOn(AbortSignal, 'any').mockImplementation(() => {
			throw new Error('AbortSignal.any is not available');
		});
		const engine = asyncRuleEngine();
		const onSubmit = vi.fn();
		const runtime = createFormRuntime({
			engine,
			config: engine.validateForm(syncForm),
			host: { focus: () => {} },
			onSubmit,
		});
		const stop = runtime.mount();

		runtime.container.setValue('handle', 'ab');
		await expect(runtime.container.validate(['handle'])).resolves.toMatchObject({ outcome: 'invalid' });
		await expect(runtime.container.checkValidity(['handle'])).resolves.toBe(false);
		runtime.container.setValue('handle', 'ada');
		await expect(runtime.container.validate(['handle'])).resolves.toMatchObject({ outcome: 'passed' });
		await expect(runtime.submit()).resolves.toBe('submitted');
		runtime.container.reset();
		stop();

		expect(onSubmit).toHaveBeenCalledOnce();
		expect(any).not.toHaveBeenCalled();
	});

	test('a rule that reads the signal makes it, once for the field', async () => {
		const any = vi.spyOn(AbortSignal, 'any');
		let reads = 0;
		const registry = createDefaultValidationRegistry([
			{
				$type: 'reads-signal',
				schema: z.looseObject({ $type: z.literal('reads-signal') }),
				metadata: { name: 'Reads signal' },
				category: 'generic',
				handler: (_rule, context) => {
					if (context.signal) reads += 1;
					return z.unknown();
				},
			},
		]);
		const scope = createValidationContext({ signal: () => AbortSignal.any([new AbortController().signal]) });

		registry.createSchema({ $type: 'reads-signal' }, scope);
		registry.createSchema({ $type: 'reads-signal' }, scope);

		expect(reads).toBe(2);
		expect(any).toHaveBeenCalledOnce();
	});
});

describe('a handler that builds the schema of another rule', () => {
	test('passes on the context it was given, signal and fetch included', async () => {
		const probe = createFetchProbe();
		const controller = new AbortController();
		const registry = createDefaultValidationRegistry(
			[
				{
					$type: 'composite',
					schema: z.looseObject({ $type: z.literal('composite') }),
					metadata: { name: 'Composite' },
					category: 'generic',
					handler: (_rule, context) => registry.createSchema({ $type: 'async', url: '/check' }, context),
				},
			],
			{ fetch: probe.fetch },
		);
		const lazy = createValidationContext({ signal: () => controller.signal });

		const parsing = registry.createSchema({ $type: 'composite' }, lazy).safeParseAsync('ada');
		await expect.poll(() => probe.calls.length).toBe(1);
		controller.abort();

		await expect(parsing).rejects.toBeInstanceOf(ValidationSuperseded);
		expect(probe.calls[0].signal?.aborted).toBe(true);
	});
});
