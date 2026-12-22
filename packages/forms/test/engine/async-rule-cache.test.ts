import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, type CreateFormEngineOptions } from '@/engine/create-form-engine';
import { validateFieldValue, validateFormValues } from '@/engine/value-validation';
import { createDebounceScope } from '@/lib/debounce';
import type { FormFetch } from '@/lib/form-fetch';
import { createFormRuntime } from '@/runtime';
import { createAsyncRuleHandler } from '@/schemas/validation/async/handler';
import type { AsyncRule } from '@/schemas/validation/types';
import { createValidationContext } from '@/schemas/validation/utils';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';
import { asyncRuleEngine, asyncRuleForm } from '../lib/async-rule-form';

const url = 'https://example.test/check';

const input = defineInput({
	value: anyValue,
	$type: 'input',
	schema: z.looseObject({ $type: z.literal('input'), name: z.string() }),
	metadata: { name: 'Input', category: 'input' },
	render: (_props: Record<string, unknown>) => null,
});

/** Checks `handle: 'x'` against rules, all with the answers of one form. */
const oneForm = (fetch: FormFetch) => {
	const engine = asyncRuleEngine({ fetch });
	const answerCache = new Map<string, unknown>();
	return (rules: readonly Omit<AsyncRule, '$type'>[]) =>
		validateFieldValue({
			element: engine.validateForm(asyncRuleForm(rules)).steps[0].elements[0],
			value: 'x',
			values: { handle: 'x' },
			fieldPath: 'handle',
			registry: engine.validations,
			debounceScope: createDebounceScope(),
			answerCache,
		});
};

describe('the async rule cache', () => {
	test("a rule never reads a verdict another rule's options produced", async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ success: true }));
		const check = oneForm(answer);

		const first = await check([{ url, expectedResponse: { success: true } }]);
		const second = await check([{ url, expectedResponse: { valid: true }, message: 'Handle taken' }]);

		expect(first.issues).toEqual([]);
		expect(second.issues).toMatchObject([{ type: 'async', message: 'Handle taken' }]);
		expect(answer).toHaveBeenCalledOnce();
	});

	test("a rule reports its own message for an answer another rule's request produced", async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: false }));
		const check = oneForm(answer);

		await check([{ url, message: 'First' }]);
		const { issues } = await check([{ url, message: 'Second' }]);

		expect(issues).toMatchObject([{ message: 'Second' }]);
		expect(answer).toHaveBeenCalledOnce();
	});

	test('debounced rules of one field share the request, and each reads the answer by its own options', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ success: true }));
		const check = oneForm(answer);

		const { issues } = await check([
			{ url, debounce: 1, expectedResponse: { success: true } },
			{ url, debounce: 1, expectedResponse: { valid: true }, message: 'Handle taken' },
		]);

		expect(issues).toEqual([expect.objectContaining({ message: 'Handle taken' })]);
		expect(answer).toHaveBeenCalledOnce();
	});

	test('debounced rules of one field with another method are another request', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));
		const check = oneForm(answer);

		await check([
			{ url, debounce: 1 },
			{ url, debounce: 1, method: 'PUT' },
		]);

		expect(answer).toHaveBeenCalledTimes(2);
		expect(answer.mock.calls.map(([, init]) => init?.method)).toEqual(expect.arrayContaining(['POST', 'PUT']));
	});

	test('debounced rules of one field with another extraPayload are another request', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));
		const check = oneForm(answer);

		await check([
			{ url, debounce: 1 },
			{ url, debounce: 1, extraPayload: { scope: 'email' } },
		]);

		expect(answer.mock.calls.map(([, init]) => init?.body)).toEqual(
			expect.arrayContaining([JSON.stringify({ value: 'x' }), JSON.stringify({ value: 'x', scope: 'email' })]),
		);
	});

	test('a different method or headers is a different request, whatever the order of the headers', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));
		const check = oneForm(answer);

		await check([{ url }]);
		await check([{ url, method: 'PUT' }]);
		await check([{ url, headers: { 'X-Tenant': 'a', 'X-Team': 'b' } }]);
		await check([{ url, headers: { 'X-Team': 'b', 'X-Tenant': 'a' } }]);

		expect(answer).toHaveBeenCalledTimes(3);
	});

	test('a rule with disableCache neither reads nor writes the cache', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));
		const check = oneForm(answer);

		await check([{ url }]);
		await check([{ url, disableCache: true }]);
		expect(answer).toHaveBeenCalledTimes(2);

		const fresh = vi.fn<FormFetch>(async () => Response.json({ valid: true }));
		const checkFresh = oneForm(fresh);
		await checkFresh([{ url, disableCache: true }]);
		await checkFresh([{ url }]);
		expect(fresh).toHaveBeenCalledTimes(2);
	});

	test('a rule reads a cached answer by its own cacheTTL, not the TTL of the rule that cached it', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		try {
			const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));
			const check = oneForm(answer);

			await check([{ url }]);
			vi.setSystemTime(Date.now() + 500);
			await check([{ url, cacheTTL: 1000 }]);
			expect(answer).toHaveBeenCalledOnce();

			vi.setSystemTime(Date.now() + 1000);
			await check([{ url, cacheTTL: 1000 }]);
			expect(answer).toHaveBeenCalledTimes(2);
		} finally {
			vi.useRealTimers();
		}
	});

	test('a cacheTTL of 0 reads no cached answer and leaves none for another rule', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		try {
			const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));
			const check = oneForm(answer);

			await check([{ url }]);
			await check([{ url, cacheTTL: 0 }]);
			expect(answer).toHaveBeenCalledTimes(2);

			await check([{ url }]);
			expect(answer).toHaveBeenCalledTimes(3);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('the lifetime of an answer', () => {
	const signup = (options: CreateFormEngineOptions, rules: readonly Omit<AsyncRule, '$type'>[] = [{ url }]) => {
		const engine = asyncRuleEngine(options);
		const config = engine.validateForm(asyncRuleForm(rules));
		const open = () => {
			const runtime = createFormRuntime({ engine, config, host: { focus: () => {} } });
			runtime.mount();
			runtime.container.setValue('handle', 'x');
			return runtime;
		};
		return { engine, config, open };
	};
	const answering = () => vi.fn<FormFetch>(async () => Response.json({ valid: true }));

	test('a form keeps an answer until it is reset', async () => {
		const fetch = answering();
		const runtime = signup({ fetch }).open();

		await runtime.container.validate();
		await runtime.container.validate();
		await runtime.container.checkValidity();
		expect(fetch).toHaveBeenCalledOnce();

		runtime.container.reset();
		runtime.container.setValue('handle', 'x');
		await runtime.container.validate();
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	test('two forms of one engine never share an answer', async () => {
		const fetch = answering();
		const { open } = signup({ fetch });

		await open().container.validate();
		await open().container.validate();

		expect(fetch).toHaveBeenCalledTimes(2);
	});

	test('an answer that arrives after a reset is not kept for the form that follows', async () => {
		const answers: ((response: Response) => void)[] = [];
		const fetch = vi.fn<FormFetch>(() => new Promise((resolve) => answers.push(resolve)));
		const runtime = signup({ fetch }).open();
		const silent = runtime.container.checkValidity();
		await expect.poll(() => answers.length).toBe(1);

		runtime.container.reset();
		answers[0](Response.json({ valid: true }));
		await silent;
		runtime.container.setValue('handle', 'x');
		const after = runtime.container.validate();

		await expect.poll(() => answers.length).toBe(2);
		answers[1](Response.json({ valid: true }));
		await after;
	});

	test('each validateFormValues call starts with no answer', async () => {
		let allowed = true;
		const check = vi.fn(async () => allowed);
		const engine = createFormEngine({
			elements: [input],
			validations: [
				{
					$type: 'mine',
					category: 'generic',
					metadata: { name: 'Mine' },
					schema: z.looseObject({ $type: z.literal('mine') }),
					handler: createAsyncRuleHandler(check),
				},
			],
		});
		const { steps } = engine.validateForm({
			id: 'order',
			steps: [{ id: 's', title: 'S', elements: [{ $type: 'input', name: 'order', rules: [{ $type: 'mine' }] }] }],
		});
		const validate = () =>
			validateFormValues({
				steps,
				values: { order: '42' },
				registry: engine.validations,
				debounceScope: createDebounceScope(),
			});

		expect((await validate()).issues).toEqual({});
		allowed = false;

		expect((await validate()).issues.order).toHaveLength(1);
		expect(check).toHaveBeenCalledTimes(2);
	});

	test('scopes given one cache share its answers', async () => {
		const fetch = answering();
		const { engine } = signup({ fetch });
		const answerCache = new Map<string, unknown>();
		const parse = () =>
			engine.validations
				.createSchema({ $type: 'async', url } as AsyncRule, createValidationContext({ answerCache }))
				.safeParseAsync('x');

		await parse();
		await parse();

		expect(fetch).toHaveBeenCalledOnce();
	});
});
