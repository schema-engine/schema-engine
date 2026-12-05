import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, type CreateFormEngineOptions } from '@/engine/create-form-engine';
import type { FormFetch } from '@/lib/form-fetch';
import { createFormRuntime } from '@/runtime';
import { ValidationUnavailable } from '@/schemas/validation/errors';
import { AsyncRuleSchema, type AsyncRule, type ValidationRegistration } from '@/schemas/validation/types';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';

const input = defineInput({
	value: anyValue,
	$type: 'input',
	schema: z.looseObject({ $type: z.literal('input'), name: z.string() }),
	metadata: { name: 'Input', category: 'input' },
	render: (_props: Record<string, unknown>) => null,
});

const config = (url: string) => ({
	id: 'signup',
	steps: [
		{
			id: 'account',
			title: 'Account',
			elements: [{ $type: 'input', name: 'handle', rules: [{ $type: 'async', url, disableCache: true }] }],
		},
	],
});

/** Submits `handle: 'ada'` through the runtime of an engine built with `options`. */
async function submitWith(options: CreateFormEngineOptions, url: string) {
	const engine = createFormEngine({ elements: [input], ...options });
	const onSubmit = vi.fn();
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm(config(url)),
		host: { focus: () => {} },
		onSubmit,
	});
	const stop = runtime.mount();
	runtime.container.setValue('handle', 'ada');
	const outcome = await runtime.submit();
	stop();
	return { outcome, snapshot: runtime.getSnapshot(), onSubmit };
}

describe('a server keeps the async rule from requesting the URL the author wrote', () => {
	let globalFetch: MockInstance<typeof globalThis.fetch>;

	beforeEach(() => {
		globalFetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ valid: true }));
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	test('a fetch that refuses fails the submission, and the global fetch is never called', async () => {
		const refuse = vi.fn<FormFetch>(async (url) => {
			throw new Error(`Refused: ${String(url)}`);
		});

		const { outcome, snapshot, onSubmit } = await submitWith({ fetch: refuse }, 'http://169.254.169.254/refuse');

		expect(outcome).toBe('failed');
		expect(snapshot.submission).toMatchObject({
			status: 'error',
			submitCount: 0,
			failures: [{ type: 'validationFailed', source: 'submission' }],
		});
		expect(refuse).toHaveBeenCalledWith('http://169.254.169.254/refuse', expect.anything());
		expect(onSubmit).not.toHaveBeenCalled();
		expect(globalFetch).not.toHaveBeenCalled();
	});

	test('the container rejects the submission with a FormValidationFailure whose reason is unavailable', async () => {
		const engine = createFormEngine({
			elements: [input],
			fetch: async () => {
				throw new Error('Refused');
			},
		});
		const runtime = createFormRuntime({
			engine,
			config: engine.validateForm(config('http://169.254.169.254/container')),
			host: { focus: () => {} },
		});
		runtime.container.setValue('handle', 'ada');

		await expect(runtime.container.submit()).rejects.toMatchObject({
			name: 'FormValidationFailure',
			path: 'handle',
			ruleType: 'async',
			reason: 'unavailable',
		});
		expect(globalFetch).not.toHaveBeenCalled();
	});

	test('an async registration that refuses overrides the built-in rule, and the global fetch is never called', async () => {
		const refuseAsync: ValidationRegistration<AsyncRule> = {
			$type: 'async',
			schema: AsyncRuleSchema,
			metadata: { name: 'Async (refused)' },
			category: 'cross-field',
			handler: () =>
				z.unknown().check(
					z.refine((value) => {
						if (
							value === undefined ||
							value === null ||
							value === '' ||
							(Array.isArray(value) && value.length === 0)
						)
							return true;
						throw new ValidationUnavailable();
					}),
				),
		};

		const { outcome, snapshot, onSubmit } = await submitWith(
			{ validations: [refuseAsync] },
			'http://169.254.169.254/override',
		);

		expect(outcome).toBe('failed');
		expect(snapshot.submission).toMatchObject({ status: 'error', failures: [{ type: 'validationFailed' }] });
		expect(onSubmit).not.toHaveBeenCalled();
		expect(globalFetch).not.toHaveBeenCalled();
	});

	test('without either, the built-in rule requests the URL through the global fetch', async () => {
		const { outcome, onSubmit } = await submitWith({}, 'http://169.254.169.254/global');

		expect(outcome).toBe('submitted');
		expect(onSubmit).toHaveBeenCalledOnce();
		expect(globalFetch).toHaveBeenCalledWith('http://169.254.169.254/global', expect.anything());
	});
});
