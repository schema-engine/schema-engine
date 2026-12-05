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

	test('a different method or headers is a different request', async () => {
		const answer = vi.fn<FormFetch>(async () => Response.json({ valid: true }));

		await submitAsyncRules({ fetch: answer }, [{ url }]);
		await submitAsyncRules({ fetch: answer }, [{ url, method: 'PUT' }]);
		await submitAsyncRules({ fetch: answer }, [{ url, headers: { 'X-Tenant': 'a' } }]);
		await submitAsyncRules({ fetch: answer }, [{ url, headers: { 'X-Tenant': 'a' } }]);

		expect(answer).toHaveBeenCalledTimes(3);
	});
});
