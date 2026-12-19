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

		expect(check).toHaveBeenCalledWith('ada', { rule: { $type: 'username' }, fetch, signal: undefined });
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
