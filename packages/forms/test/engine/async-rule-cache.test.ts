import { afterEach, describe, expect, test, vi } from 'vitest';
import type { FormFetch } from '@/lib/form-fetch';
import { submitAsyncRules } from '../lib/async-rule-form';

const url = 'https://example.test/check';

describe('the async rule cache', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("an engine never reads an answer another engine's fetch produced", async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const globalFetch = vi
			.spyOn(globalThis, 'fetch')
			.mockImplementation(async () => Response.json({ valid: true }));
		const refuse = vi.fn<FormFetch>(async (requested) => {
			throw new Error(`Refused: ${String(requested)}`);
		});

		expect((await submitAsyncRules({}, [{ url }])).outcome).toBe('submitted');
		expect(globalFetch).toHaveBeenCalledOnce();

		expect((await submitAsyncRules({ fetch: refuse }, [{ url }])).outcome).toBe('failed');
		expect(refuse).toHaveBeenCalledWith(url, expect.anything());

		expect((await submitAsyncRules({}, [{ url }])).outcome).toBe('submitted');
		expect(globalFetch).toHaveBeenCalledOnce();
	});

	test("a rule never reads a verdict another rule's options produced", async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ success: true }));

		const first = await submitAsyncRules({ fetch: answer }, [{ url, expectedResponse: { success: true } }]);
		const second = await submitAsyncRules({ fetch: answer }, [
			{ url, expectedResponse: { valid: true }, message: 'Handle taken' },
		]);

		expect(first.outcome).toBe('submitted');
		expect(second.outcome).toBe('invalid');
		expect(second.errors.handle).toMatchObject({ type: 'async', message: 'Handle taken' });
		expect(answer).toHaveBeenCalledOnce();
	});

	test("a rule reports its own message for an answer another rule's request produced", async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: false }));

		await submitAsyncRules({ fetch: answer }, [{ url, message: 'First' }]);
		const { errors } = await submitAsyncRules({ fetch: answer }, [{ url, message: 'Second' }]);

		expect(errors.handle).toMatchObject({ message: 'Second' });
		expect(answer).toHaveBeenCalledOnce();
	});

	test('debounced rules of one field share the request, and each reads the answer by its own options', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ success: true }));

		const { errors } = await submitAsyncRules({ fetch: answer }, [
			{ url, debounce: 1, expectedResponse: { success: true } },
			{ url, debounce: 1, expectedResponse: { valid: true }, message: 'Handle taken' },
		]);

		expect(errors.handle?.all).toEqual([expect.objectContaining({ message: 'Handle taken' })]);
		expect(answer).toHaveBeenCalledOnce();
	});

	test('debounced rules of one field with another method are another request', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));

		await submitAsyncRules({ fetch: answer }, [
			{ url, debounce: 1 },
			{ url, debounce: 1, method: 'PUT' },
		]);

		expect(answer).toHaveBeenCalledTimes(2);
		expect(answer.mock.calls.map(([, init]) => init?.method)).toEqual(expect.arrayContaining(['POST', 'PUT']));
	});

	test('debounced rules of one field with another extraPayload are another request', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));

		await submitAsyncRules({ fetch: answer }, [
			{ url, debounce: 1 },
			{ url, debounce: 1, extraPayload: { scope: 'email' } },
		]);

		expect(answer.mock.calls.map(([, init]) => init?.body)).toEqual(
			expect.arrayContaining([JSON.stringify({ value: 'x' }), JSON.stringify({ value: 'x', scope: 'email' })]),
		);
	});

	test('a different method or headers is a different request, whatever the order of the headers', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));

		await submitAsyncRules({ fetch: answer }, [{ url }]);
		await submitAsyncRules({ fetch: answer }, [{ url, method: 'PUT' }]);
		await submitAsyncRules({ fetch: answer }, [{ url, headers: { 'X-Tenant': 'a', 'X-Team': 'b' } }]);
		await submitAsyncRules({ fetch: answer }, [{ url, headers: { 'X-Team': 'b', 'X-Tenant': 'a' } }]);

		expect(answer).toHaveBeenCalledTimes(3);
	});

	test('a rule with disableCache neither reads nor writes the cache', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));

		await submitAsyncRules({ fetch: answer }, [{ url }]);
		await submitAsyncRules({ fetch: answer }, [{ url, disableCache: true }]);
		expect(answer).toHaveBeenCalledTimes(2);

		const fresh = vi.fn<FormFetch>(async () => Response.json({ valid: true }));
		await submitAsyncRules({ fetch: fresh }, [{ url, disableCache: true }]);
		await submitAsyncRules({ fetch: fresh }, [{ url }]);
		expect(fresh).toHaveBeenCalledTimes(2);
	});

	test('a rule reads a cached answer by its own cacheTTL, not the TTL of the rule that cached it', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		try {
			const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));

			await submitAsyncRules({ fetch: answer }, [{ url }]);
			vi.setSystemTime(Date.now() + 500);
			await submitAsyncRules({ fetch: answer }, [{ url, cacheTTL: 1000 }]);
			expect(answer).toHaveBeenCalledOnce();

			vi.setSystemTime(Date.now() + 1000);
			await submitAsyncRules({ fetch: answer }, [{ url, cacheTTL: 1000 }]);
			expect(answer).toHaveBeenCalledTimes(2);
		} finally {
			vi.useRealTimers();
		}
	});

	test('a cacheTTL of 0 reads no cached answer and leaves none for another rule', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		try {
			const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));

			await submitAsyncRules({ fetch: answer }, [{ url }]);
			await submitAsyncRules({ fetch: answer }, [{ url, cacheTTL: 0 }]);
			expect(answer).toHaveBeenCalledTimes(2);

			await submitAsyncRules({ fetch: answer }, [{ url }]);
			expect(answer).toHaveBeenCalledTimes(3);
		} finally {
			vi.useRealTimers();
		}
	});
});
