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
import { validateFieldValue } from '@/engine/value-validation';
import { markNormalizedElementConfig } from '@/lib/normalized-form-config';
import { createValidationContext } from '@/schemas/validation/utils';
import type { ValidationRegistration } from '@/schemas/validation/types';

type UsernameRule = { $type: 'username'; message?: string };

/** A fresh request function per test: the answer cache belongs to it, so no test reads another's answers. */
const freshFetch = (): FormFetch => async () => Response.json({});

const parse = (
	check: (value: unknown, context: AsyncCheckContext<UsernameRule>) => Promise<AsyncCheckAnswer> | AsyncCheckAnswer,
	options: Parameters<typeof createAsyncRuleHandler>[1],
	{
		fetch = freshFetch(),
		signal,
		debounceScope,
	}: { fetch?: FormFetch; signal?: AbortSignal; debounceScope?: ReturnType<typeof createDebounceScope> } = {},
) => {
	const handler = createAsyncRuleHandler<UsernameRule>(check, options);
	return (value: unknown, own: { signal?: AbortSignal } = {}) => {
		const checkSignal = own.signal ?? signal;
		return handler(
			{ $type: 'username' },
			{
				...createValidationContext({ fieldPath: 'username', signal: checkSignal, debounceScope }),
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
			values: {},
			resolve: expect.any(Function),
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

		test('is the handler own: another handler on the same fetch asks for itself', async () => {
			const fetch = freshFetch();
			const first = vi.fn(async () => true);
			const second = vi.fn(async () => true);

			await parse(first, {}, { fetch })('ada');
			await parse(second, {}, { fetch })('ada');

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

const validatePostcode = (registry: ReturnType<typeof postcodeRegistry>, values: Record<string, unknown>) =>
	validateFieldValue({
		element: markNormalizedElementConfig({ $type: 'input', name: 'postcode', rules: [{ $type: 'postcode' }] }),
		value: values.postcode,
		values,
		fieldPath: 'postcode',
		registry,
		debounceScope: createDebounceScope(),
	});

describe('a check that reads another field', () => {
	test('reads the declared field, by its reference, from dependsOn, resolve and values', async () => {
		const seen = vi.fn();
		const registry = postcodeRegistry(async (_value, { dependsOn, resolve, values }) => {
			seen({ dependsOn, resolved: resolve('country'), values });
			return true;
		});

		await validatePostcode(registry, country('DE'));

		expect(seen).toHaveBeenCalledWith({
			dependsOn: { country: 'DE' },
			resolved: 'DE',
			values: country('DE'),
		});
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

	test('does not key the cache by a field the registration does not declare', async () => {
		const check = vi.fn(async () => true);
		const registry = postcodeRegistry(check, {}, []);

		await validatePostcode(registry, country('DE'));
		await validatePostcode(registry, country('FR'));

		expect(check).toHaveBeenCalledOnce();
	});

	test('resolves a declared sibling inside its own array row', async () => {
		const seen = vi.fn();
		const registry = postcodeRegistry(async (_value, { dependsOn, resolve }) => {
			seen({ dependsOn, resolved: resolve('country') });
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

		expect(seen).toHaveBeenCalledWith({ dependsOn: { country: 'FR' }, resolved: 'FR' });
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

	test('are absent from an answer that gives none, as before', async () => {
		const registry = postcodeRegistry(async () => ({ valid: false, message: 'No' }));

		const { issues } = await validatePostcode(registry, country('DE'));

		expect(issues).toEqual([{ type: 'postcode', severity: 'error' }]);
	});
});
