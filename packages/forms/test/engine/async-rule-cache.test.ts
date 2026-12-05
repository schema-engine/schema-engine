import { afterEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, type CreateFormEngineOptions } from '@/engine/create-form-engine';
import type { FormFetch } from '@/lib/form-fetch';
import { createFormRuntime } from '@/runtime';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';

const input = defineInput({
	value: anyValue,
	$type: 'input',
	schema: z.looseObject({ $type: z.literal('input'), name: z.string() }),
	metadata: { name: 'Input', category: 'input' },
	render: (_props: Record<string, unknown>) => null,
});

const config = {
	id: 'signup',
	steps: [
		{
			id: 'account',
			title: 'Account',
			elements: [
				{ $type: 'input', name: 'handle', rules: [{ $type: 'async', url: 'https://example.test/check' }] },
			],
		},
	],
};

/** Submits `handle: 'x'` through the runtime of an engine built with `options`. */
async function submitWith(options: CreateFormEngineOptions) {
	const engine = createFormEngine({ elements: [input], ...options });
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm(config),
		host: { focus: () => {} },
		onSubmit: () => {},
	});
	const stop = runtime.mount();
	runtime.container.setValue('handle', 'x');
	const outcome = await runtime.submit();
	stop();
	return outcome;
}

describe('the async rule cache', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("an engine never reads an answer another engine's fetch produced", async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const globalFetch = vi
			.spyOn(globalThis, 'fetch')
			.mockImplementation(async () => Response.json({ valid: true }));
		const refuse = vi.fn<FormFetch>(async (url) => {
			throw new Error(`Refused: ${String(url)}`);
		});

		expect(await submitWith({})).toBe('submitted');
		expect(globalFetch).toHaveBeenCalledOnce();

		expect(await submitWith({ fetch: refuse })).toBe('failed');
		expect(refuse).toHaveBeenCalledWith('https://example.test/check', expect.anything());

		expect(await submitWith({})).toBe('submitted');
		expect(globalFetch).toHaveBeenCalledOnce();
	});
});
