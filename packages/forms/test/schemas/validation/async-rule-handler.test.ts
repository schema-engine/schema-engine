import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createDebounceScope } from '@/lib/debounce';
import { fetchUntil, type FormFetch } from '@/lib/form-fetch';
import {
	createAsyncRuleHandler,
	type AsyncCheckAnswer,
	type AsyncCheckContext,
} from '@/schemas/validation/async/handler';
import { REPORTED_TEXT, ValidationSuperseded, ValidationUnavailable } from '@/schemas/validation/errors';
import { createValidationRegistry } from '@/schemas/validation/validation-registry';
import { validateFieldValue, validateFormValues } from '@/engine/value-validation';
import { markNormalizedElementConfig } from '@/lib/normalized-form-config';
import { createValidationContext } from '@/schemas/validation/utils';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { issueText } from '@/state-container/issue-text';
import { defineInput } from '@/types';
import { anyValue } from '../../lib/any-value';
import type { ValidationRegistration } from '@/schemas/validation/types';

type UsernameRule = { $type: 'username'; message?: string };

/** A request function of its own, for a test that asserts which one a check is handed. */
const freshFetch = (): FormFetch => async () => Response.json({});

const parse = (
	check: (value: unknown, context: AsyncCheckContext<UsernameRule>) => Promise<AsyncCheckAnswer> | AsyncCheckAnswer,
	options: Parameters<typeof createAsyncRuleHandler>[1],
	{
		fetch = freshFetch(),
		signal,
		debounceScope,
		answerCache = new Map(),
	}: {
		fetch?: FormFetch;
		signal?: AbortSignal;
		debounceScope?: ReturnType<typeof createDebounceScope>;
		answerCache?: Map<string, unknown>;
	} = {},
) => {
	const handler = createAsyncRuleHandler<UsernameRule>(check, options);
	return (value: unknown, own: { signal?: AbortSignal } = {}) => {
		const checkSignal = own.signal ?? signal;
		return handler(
			{ $type: 'username' },
			{
				...createValidationContext({ fieldPath: 'username', signal: checkSignal, debounceScope, answerCache }),
				fetch: checkSignal ? fetchUntil(fetch, checkSignal) : fetch,
			},
		).safeParseAsync(value);
	};
};

const unavailable = async (): Promise<boolean> => {
	throw new ValidationUnavailable();
};

const held: FormFetch = () => new Promise(() => {});

describe('createAsyncRuleHandler', () => {
	test('reports a value the check refuses, with the text it gave', async () => {
		const run = parse(async () => ({ valid: false, message: 'Taken' }), {});

		const result = await run('ada');

		const issue = result.error?.issues[0];
		expect(issue?.code === 'custom' ? issue.params?.[REPORTED_TEXT] : undefined).toBe('Taken');
	});

	test('passes a value the check accepts, and an empty one without asking', async () => {
		const check = vi.fn(async () => true);
		const run = parse(check, {});

		await expect(run('ada')).resolves.toMatchObject({ success: true });
		await expect(run('')).resolves.toMatchObject({ success: true });

		expect(check).toHaveBeenCalledOnce();
	});

	test('hands the check the rule and the engine fetch', async () => {
		const fetch = freshFetch();
		const check = vi.fn(async () => true);

		await parse(check, {}, { fetch })('ada');

		expect(check).toHaveBeenCalledWith('ada', {
			rule: { $type: 'username' },
			fetch,
			signal: undefined,
			dependsOn: {},
		});
	});

	test('can be a registration handler', async () => {
		const registration: ValidationRegistration<UsernameRule> = {
			$type: 'username',
			schema: z.looseObject({ $type: z.literal('username') }),
			metadata: { name: 'Username' },
			category: 'generic',
			handler: createAsyncRuleHandler<UsernameRule>(async (value) => value !== 'taken'),
		};
		const registry = createValidationRegistry([registration]);

		const schema = registry.createSchema({ $type: 'username' }, createValidationContext());

		await expect(schema.safeParseAsync('taken')).resolves.toMatchObject({ success: false });
		await expect(schema.safeParseAsync('free')).resolves.toMatchObject({ success: true });
	});

	describe('the answer cache', () => {
		test('answers a repeated value without asking again, and a different one by asking', async () => {
			const check = vi.fn(async (value: unknown) => value !== 'taken');
			const run = parse(check, {});

			await run('free');
			await run('free');
			await run('taken');

			expect(check).toHaveBeenCalledTimes(2);
		});

		test('keeps a refusal, with its text', async () => {
			const check = vi.fn(async () => ({ valid: false, message: 'Taken' }));
			const run = parse(check, {});

			await run('ada');
			const again = await run('ada');

			expect(check).toHaveBeenCalledOnce();
			expect(again.success).toBe(false);
		});

		test('is off with disableCache and reads nothing with a cacheTTL of 0', async () => {
			const off = vi.fn(async () => true);
			const zero = vi.fn(async () => true);
			const runOff = parse(off, { disableCache: true });
			const runZero = parse(zero, { cacheTTL: 0 });

			await runOff('ada');
			await runOff('ada');
			await runZero('ada');
			await runZero('ada');

			expect(off).toHaveBeenCalledTimes(2);
			expect(zero).toHaveBeenCalledTimes(2);
		});

		test('is the handler own: another handler on the same cache asks for itself', async () => {
			const answerCache = new Map<string, unknown>();
			const first = vi.fn(async () => true);
			const second = vi.fn(async () => true);

			await parse(first, {}, { answerCache })('ada');
			await parse(second, {}, { answerCache })('ada');

			expect(first).toHaveBeenCalledOnce();
			expect(second).toHaveBeenCalledOnce();
		});
	});

	describe('when the service is unavailable', () => {
		test('block, the default, makes the rule fail to run', async () => {
			await expect(parse(unavailable, {})('ada')).rejects.toBeInstanceOf(ValidationUnavailable);
			await expect(parse(unavailable, { onUnavailable: 'block' })('ada')).rejects.toBeInstanceOf(
				ValidationUnavailable,
			);
		});

		test('pass lets the value through', async () => {
			await expect(parse(unavailable, { onUnavailable: 'pass' })('ada')).resolves.toMatchObject({
				success: true,
			});
		});

		test('pass does not cache the pass: the next check asks again, and its answer counts', async () => {
			const check = vi
				.fn<(value: unknown) => Promise<boolean>>()
				.mockRejectedValueOnce(new ValidationUnavailable())
				.mockResolvedValue(false);
			const run = parse(check, { onUnavailable: 'pass' });

			await expect(run('ada')).resolves.toMatchObject({ success: true });
			await expect(run('ada')).resolves.toMatchObject({ success: false });

			expect(check).toHaveBeenCalledTimes(2);
		});

		test('pass lets only ValidationUnavailable through', async () => {
			const run = parse(
				async () => {
					throw new Error('broken');
				},
				{ onUnavailable: 'pass' },
			);

			await expect(run('ada')).rejects.toThrow('broken');
		});
	});

	describe('when the check is overtaken', () => {
		test('a check handed the signal sees it abort, and the rule reports ValidationSuperseded rather than unavailable', async () => {
			const controller = new AbortController();
			let received: AbortSignal | undefined;
			const run = parse(
				(_value, { signal }) => {
					received = signal;
					return new Promise<boolean>((_, reject) => {
						signal?.addEventListener('abort', () => reject(new Error('stopped')));
					});
				},
				{ onUnavailable: 'pass' },
				{ signal: controller.signal },
			);

			const parsing = run('ada');
			await expect.poll(() => received).toBeDefined();
			controller.abort();

			await expect(parsing).rejects.toBeInstanceOf(ValidationSuperseded);
		});

		test('a check that is already overtaken does not run', async () => {
			const controller = new AbortController();
			controller.abort();
			const check = vi.fn(async () => true);

			await expect(parse(check, {}, { signal: controller.signal })('ada')).rejects.toBeInstanceOf(
				ValidationSuperseded,
			);

			expect(check).not.toHaveBeenCalled();
		});

		test('the fetch of the check is ended by the signal, without code of its own', async () => {
			const controller = new AbortController();
			const run = parse(
				(_value, { fetch }) => fetch('/taken').then(() => true),
				{},
				{ fetch: held, signal: controller.signal },
			);

			const parsing = run('ada');
			controller.abort();

			await expect(parsing).rejects.toBeInstanceOf(ValidationSuperseded);
		});
	});

	describe('with a debounce', () => {
		beforeEach(() => {
			vi.useFakeTimers();
		});

		afterEach(() => {
			vi.useRealTimers();
		});

		test('asks once for the latest value, and a replaced one has no result', async () => {
			const check = vi.fn(async () => true);
			const run = parse(check, { debounce: 300 }, { debounceScope: createDebounceScope() });

			const first = run('ad');
			await vi.advanceTimersByTimeAsync(100);
			const second = run('ada');
			const settled = Promise.allSettled([first, second]);
			await vi.advanceTimersByTimeAsync(300);

			const [replaced, latest] = await settled;
			expect(replaced).toMatchObject({ status: 'rejected', reason: expect.any(ValidationSuperseded) });
			expect(latest).toMatchObject({ status: 'fulfilled', value: { success: true } });
			expect(check).toHaveBeenCalledOnce();
			expect(check).toHaveBeenCalledWith('ada', expect.anything());
		});

		test('a replaced check of the same value shares the request, which the check never sees ended while one waits', async () => {
			let received: AbortSignal | undefined;
			const check = vi.fn(async (_value: unknown, { signal }: AsyncCheckContext<UsernameRule>) => {
				received = signal;
				return true;
			});
			const scope = createDebounceScope();
			const older = new AbortController();
			const newer = new AbortController();

			const run = parse(check, { debounce: 300 }, { debounceScope: scope });

			const first = run('ada', { signal: older.signal });
			const second = run('ada', { signal: newer.signal });
			newer.abort();
			await vi.advanceTimersByTimeAsync(300);

			await expect(first).resolves.toMatchObject({ success: true });
			await second;
			expect(check).toHaveBeenCalledOnce();
			expect(received?.aborted).toBe(false);
		});
	});
});

type PostcodeRule = { $type: 'postcode'; message?: string };

const country = (code: string) => ({ country: code, postcode: '10115' });

/** A `postcode` registration whose check reads the `country` field, which it declares through `dependsOn`. */
const postcodeRegistry = (
	check: (value: unknown, context: AsyncCheckContext<PostcodeRule>) => Promise<AsyncCheckAnswer> | AsyncCheckAnswer,
	options: Parameters<typeof createAsyncRuleHandler>[1] = {},
	dependsOn: readonly string[] = ['country'],
) => {
	const registration: ValidationRegistration<PostcodeRule> = {
		$type: 'postcode',
		schema: z.looseObject({ $type: z.literal('postcode') }),
		metadata: { name: 'Postcode' },
		category: 'cross-field',
		handler: createAsyncRuleHandler<PostcodeRule>(check, options),
		dependsOn: () => dependsOn,
	};
	return createValidationRegistry([registration], { fetch: freshFetch() });
};

/** The answers of the one form each registry stands for. */
const answersOf = new WeakMap<object, Map<string, unknown>>();

const validatePostcode = (registry: ReturnType<typeof postcodeRegistry>, values: Record<string, unknown>) => {
	const answerCache = answersOf.get(registry) ?? new Map<string, unknown>();
	answersOf.set(registry, answerCache);
	return validateFieldValue({
		element: markNormalizedElementConfig({ $type: 'input', name: 'postcode', rules: [{ $type: 'postcode' }] }),
		value: values.postcode,
		values,
		fieldPath: 'postcode',
		registry,
		debounceScope: createDebounceScope(),
		answerCache,
	});
};

describe('a check that reads another field', () => {
	test('reads the declared field by its reference, and is called with an empty one', async () => {
		const seen = vi.fn();
		const registry = postcodeRegistry(async (_value, { dependsOn }) => {
			seen(dependsOn);
			return true;
		});

		await validatePostcode(registry, country('DE'));
		await validatePostcode(registry, { postcode: '10115' });

		expect(seen).toHaveBeenNthCalledWith(1, { country: 'DE' });
		expect(seen).toHaveBeenNthCalledWith(2, { country: undefined });
	});

	test('misses the cache when a declared field changes, and hits it when none does', async () => {
		const check = vi.fn(async (value: unknown, { dependsOn }: AsyncCheckContext<PostcodeRule>) =>
			dependsOn.country === 'DE' ? value === '10115' : value === '75001',
		);
		const registry = postcodeRegistry(check);

		const german = await validatePostcode(registry, country('DE'));
		await validatePostcode(registry, country('DE'));
		const french = await validatePostcode(registry, country('FR'));
		const back = await validatePostcode(registry, country('DE'));

		expect(check).toHaveBeenCalledTimes(2);
		expect(german.issues).toEqual([]);
		expect(french.issues).toHaveLength(1);
		expect(back.issues).toEqual([]);
	});

	test('resolves a declared sibling inside its own array row', async () => {
		const seen = vi.fn();
		const registry = postcodeRegistry(async (_value, { dependsOn }) => {
			seen(dependsOn);
			return true;
		});

		await validateFieldValue({
			element: markNormalizedElementConfig({ $type: 'input', name: 'postcode', rules: [{ $type: 'postcode' }] }),
			value: '75001',
			values: { rows: [{ country: 'DE' }, { country: 'FR', postcode: '75001' }] },
			fieldPath: 'rows.1.postcode',
			registry,
			debounceScope: createDebounceScope(),
		});

		expect(seen).toHaveBeenCalledWith({ country: 'FR' });
	});
});

describe('the params of an answer', () => {
	test('reach the issue after the params of the registration, with the text', async () => {
		const registration: ValidationRegistration<PostcodeRule> = {
			$type: 'postcode',
			schema: z.looseObject({ $type: z.literal('postcode') }),
			metadata: { name: 'Postcode' },
			category: 'generic',
			handler: createAsyncRuleHandler<PostcodeRule>(async () => ({
				valid: false,
				message: 'Unknown region',
				params: { reason: 'unknownRegion', region: 'XX' },
			})),
			params: () => ({ region: 'rule', format: '#####' }),
			message: (_rule, reported) => reported,
		};
		const registry = createValidationRegistry([registration], { fetch: freshFetch() });

		const { issues } = await validatePostcode(registry, country('DE'));

		expect(issues).toEqual([
			{
				type: 'postcode',
				params: { region: 'XX', format: '#####', reason: 'unknownRegion' },
				message: 'Unknown region',
				severity: 'error',
			},
		]);
	});

	test('survive the cache: a repeated refusal reports them again', async () => {
		const check = vi.fn(async () => ({ valid: false, params: { reason: 'badChecksum' } }));
		const registry = postcodeRegistry(check);

		await validatePostcode(registry, country('DE'));
		const { issues } = await validatePostcode(registry, country('DE'));

		expect(check).toHaveBeenCalledOnce();
		expect(issues).toEqual([{ type: 'postcode', params: { reason: 'badChecksum' }, severity: 'error' }]);
	});
});

const withDependency = (dependency: unknown) => {
	const check = vi.fn(async () => false);
	const registry = postcodeRegistry(check);
	return { check, run: () => validatePostcode(registry, { country: dependency, postcode: '10115' }) };
};

describe('a check whose dependencies are not plain data', () => {
	test.each([
		['a Set', () => new Set(['DE'])],
		['a File', () => new File(['x'], 'x.txt')],
		['a NaN', () => Number.NaN],
		['a Date', () => new Date(0)],
	])('with %s asks every time, as it cannot tell two of them apart', async (_name, make) => {
		const { check, run } = withDependency(make());

		await run();
		await run();

		expect(check).toHaveBeenCalledTimes(2);
	});

	test('with a BigInt does not throw, and asks every time', async () => {
		const { check, run } = withDependency(1n);

		await run();
		await run();

		expect(check).toHaveBeenCalledTimes(2);
	});

	test('with plain data is answered from the cache', async () => {
		const { check, run } = withDependency({ code: 'DE', regions: ['a', null, 1] });

		await run();
		await run();

		expect(check).toHaveBeenCalledOnce();
	});

	test('keeps the debounce wait, and a newer check supersedes the older without sharing its request', async () => {
		vi.useFakeTimers();
		try {
			const check = vi.fn(async () => true);
			const run = parse(check, { debounce: 300 }, { debounceScope: createDebounceScope() });
			const file = (name: string) => new File(['x'], name);

			const older = run(file('a.pdf'));
			await vi.advanceTimersByTimeAsync(100);
			const newer = run(file('a.pdf'));
			const settled = Promise.allSettled([older, newer]);
			await vi.advanceTimersByTimeAsync(299);
			expect(check).not.toHaveBeenCalled();
			await vi.advanceTimersByTimeAsync(1);

			const [replaced, latest] = await settled;
			expect(replaced).toMatchObject({ status: 'rejected', reason: expect.any(ValidationSuperseded) });
			expect(latest).toMatchObject({ status: 'fulfilled', value: { success: true } });
			expect(check).toHaveBeenCalledOnce();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('a value with no exact key', () => {
	const pairs: [string, () => unknown, () => unknown][] = [
		['a File', () => new File(['a'], 'clean.pdf'), () => new File(['bb'], 'virus.exe')],
		['a list of files', () => [new File(['a'], 'clean.pdf')], () => [new File(['bb'], 'virus.exe')]],
		['a Set', () => new Set(['a']), () => new Set(['b'])],
		['a Map', () => new Map([['a', 1]]), () => new Map([['b', 2]])],
		['a Date', () => new Date(0), () => new Date(1)],
		['a BigInt', () => 1n, () => 2n],
		['a NaN', () => Number.NaN, () => [Number.NaN]],
	];

	test.each(pairs)('%s is checked again, and another one is not given its answer', async (_name, first, second) => {
		const clean = first();
		const check = vi.fn(async (value: unknown) => Object.is(value, clean));
		const run = parse(check, {});

		await expect(run(clean)).resolves.toMatchObject({ success: true });
		await expect(run(second())).resolves.toMatchObject({ success: false });
		await run(clean);

		expect(check).toHaveBeenCalledTimes(3);
	});

	test('in the rule itself keeps two differently configured rules apart, and still debounces', async () => {
		vi.useFakeTimers();
		try {
			const check = vi.fn(async () => true);
			const handler = createAsyncRuleHandler<{ $type: 'username'; allowed: Set<string> }>(check, {
				debounce: 300,
			});
			const context = { ...createValidationContext({ fieldPath: 'username' }), fetch: freshFetch() };
			const first = { $type: 'username' as const, allowed: new Set(['a']) };
			const second = { $type: 'username' as const, allowed: new Set(['b']) };

			const settled = Promise.allSettled([
				handler(first, context).safeParseAsync('ada'),
				handler(second, context).safeParseAsync('ada'),
			]);
			await vi.advanceTimersByTimeAsync(300);

			await expect(settled).resolves.toMatchObject([{ status: 'fulfilled' }, { status: 'fulfilled' }]);
			expect(check).toHaveBeenCalledTimes(2);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('checks that share a debounce scope', () => {
	const username = (check: () => Promise<boolean>) => ({
		$type: 'username',
		category: 'generic' as const,
		metadata: { name: 'Username' },
		schema: z.looseObject({ $type: z.literal('username') }),
		handler: createAsyncRuleHandler(check, { debounce: 10 }),
	});
	const steps = [
		{
			id: 's',
			title: 'S',
			elements: [
				markNormalizedElementConfig({ $type: 'input', name: 'username', rules: [{ $type: 'username' }] }),
			],
		},
	];

	test('for two validateFormValues calls never share a verdict: the older one has none', async () => {
		const check = vi.fn(async () => true);
		const registry = createValidationRegistry([username(check)]);
		const debounceScope = createDebounceScope();
		const validate = () => validateFormValues({ steps, values: { username: 'ada' }, registry, debounceScope });

		const [alice, bob] = await Promise.all([validate(), validate()]);

		expect(alice.superseded).toEqual(['username']);
		expect(bob).toMatchObject({ superseded: [], issues: {}, failures: {} });
		expect(check).toHaveBeenCalledOnce();
	});

	test('of one form share the request for the very same file', async () => {
		const check = vi.fn(async () => true);
		const run = parse(check, { debounce: 10 }, { debounceScope: createDebounceScope() });
		const file = new File(['x'], 'a.pdf');

		const results = await Promise.all([run(file), run(file)]);

		expect(results).toMatchObject([{ success: true }, { success: true }]);
		expect(check).toHaveBeenCalledOnce();
	});

	test('in two rows with the same value each ask, though the rule has no exact key', async () => {
		const check = vi.fn(async () => true);
		const handler = createAsyncRuleHandler<{ $type: 'username'; allowed: Set<string> }>(check, { debounce: 10 });
		const rule = { $type: 'username' as const, allowed: new Set(['a']) };
		const shared = { debounceScope: createDebounceScope(), answerCache: new Map<string, unknown>() };
		const row = (fieldPath: string) =>
			handler(rule, {
				...createValidationContext({ ...shared, fieldPath }),
				fetch: freshFetch(),
			}).safeParseAsync('ada');

		await expect(Promise.all([row('rows.0.name'), row('rows.1.name')])).resolves.toHaveLength(2);

		expect(check).toHaveBeenCalledTimes(2);
	});
});

test('a rule with an option left undefined is still answered from the cache', async () => {
	const check = vi.fn(async () => true);
	const handler = createAsyncRuleHandler<UsernameRule>(check);
	const context = { ...createValidationContext({ fieldPath: 'username' }), fetch: freshFetch() };

	await handler({ $type: 'username', message: undefined }, context).safeParseAsync('ada');
	await handler({ $type: 'username' }, context).safeParseAsync('ada');

	expect(check).toHaveBeenCalledOnce();
});

test('an overtaken check that answers late never replaces the newer answer', async () => {
	const answers: ((valid: boolean) => void)[] = [];
	const check = vi.fn(() => new Promise<boolean>((resolve) => answers.push(resolve)));
	const run = parse(check, {});
	const overtaken = new AbortController();

	const older = run('ada', { signal: overtaken.signal });
	overtaken.abort();
	const newer = run('ada');
	answers[1](true);
	await expect(newer).resolves.toMatchObject({ success: true });
	answers[0](false);
	await expect(older).rejects.toBeInstanceOf(ValidationSuperseded);

	await expect(run('ada')).resolves.toMatchObject({ success: true });
	expect(check).toHaveBeenCalledTimes(2);
});

describe('onUnavailable pass with dependencies', () => {
	test('does not cache the pass for that dependency key: the next check for it asks again', async () => {
		const check = vi
			.fn<(value: unknown, context: AsyncCheckContext<PostcodeRule>) => Promise<boolean>>()
			.mockRejectedValueOnce(new ValidationUnavailable())
			.mockResolvedValue(false);
		const registry = postcodeRegistry(check, { onUnavailable: 'pass' });

		const passed = await validatePostcode(registry, country('DE'));
		const refused = await validatePostcode(registry, country('DE'));
		const again = await validatePostcode(registry, country('DE'));

		expect(passed.issues).toEqual([]);
		expect(refused.issues).toHaveLength(1);
		expect(again.issues).toHaveLength(1);
		expect(check).toHaveBeenCalledTimes(2);
	});
});

const input = defineInput({
	value: anyValue,
	$type: 'input',
	schema: z.looseObject({ $type: z.literal('input'), name: z.string() }),
	metadata: { name: 'Input', category: 'input' },
	render: (_props: Record<string, unknown>) => null,
});

/** A runtime over `country` and `postcode`, the second checked by `check` and its refusal text built by the engine's formatter. */
const postcodeRuntime = (check: Parameters<typeof postcodeRegistry>[0], options: AsyncRuleOptionsForTest = {}) => {
	const registration: ValidationRegistration<PostcodeRule> = {
		$type: 'postcode',
		schema: z.looseObject({ $type: z.literal('postcode') }),
		metadata: { name: 'Postcode' },
		category: 'cross-field',
		handler: createAsyncRuleHandler<PostcodeRule>(check, options),
		dependsOn: () => ['country'],
	};
	const engine = createFormEngine({
		elements: [input],
		validations: [registration],
		fetch: freshFetch(),
		formatIssue: ({ type, params }) =>
			type === 'postcode' && typeof params?.reason === 'string' ? `postcode.${params.reason}` : '',
	});
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm({
			id: 'address',
			steps: [
				{
					id: 'address',
					title: 'Address',
					elements: [
						{ $type: 'input', name: 'country' },
						{ $type: 'input', name: 'postcode', rules: [{ $type: 'postcode' }] },
					],
				},
			],
		}),
		host: { focus: () => {} },
	});
	return { engine, runtime, stop: runtime.mount() };
};

type AsyncRuleOptionsForTest = Parameters<typeof createAsyncRuleHandler>[1];

describe('a postcode field in a runtime', () => {
	test('a dependency that changes while a debounced check waits: no request is sent for the old one, and nothing is cached for it', async () => {
		const check = vi.fn(async (_value: unknown, { dependsOn }: AsyncCheckContext<PostcodeRule>) => ({
			valid: dependsOn.country === 'DE',
		}));
		const { runtime, stop } = postcodeRuntime(check, { debounce: 20 });
		runtime.container.setValue('postcode', '10115');
		runtime.container.setValue('country', 'DE');

		const older = runtime.container.validate(['postcode']);
		runtime.container.setValue('country', 'FR');
		const newer = runtime.container.validate(['postcode']);

		await expect(newer).resolves.toMatchObject({ outcome: 'invalid' });
		await expect(older).resolves.toMatchObject({ outcome: 'invalid' });
		expect(check).toHaveBeenCalledOnce();
		expect(check.mock.calls[0][1].dependsOn).toEqual({ country: 'FR' });

		runtime.container.setValue('country', 'DE');

		await expect(runtime.container.validate(['postcode'])).resolves.toMatchObject({ outcome: 'passed' });
		expect(check).toHaveBeenCalledTimes(2);
		stop();
	});

	test('a cached refusal reaches the formatter with its params, as the first one did', async () => {
		const check = vi.fn(async () => ({ valid: false, params: { reason: 'unknownRegion' } }));
		const { engine, runtime, stop } = postcodeRuntime(check);
		runtime.container.setValue('postcode', '10115');
		runtime.container.setValue('country', 'DE');

		const textOf = () => {
			const issue = runtime.container.getSnapshot().errors.postcode;
			return issue && issueText(issue, 'postcode', engine.getIssueFormatter());
		};
		await runtime.container.validate(['postcode']);
		const first = textOf();
		await runtime.container.validate(['postcode']);

		expect(first).toBe('postcode.unknownRegion');
		expect(textOf()).toBe('postcode.unknownRegion');
		expect(check).toHaveBeenCalledOnce();
		stop();
	});
});
