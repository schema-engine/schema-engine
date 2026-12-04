import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { autoSavePlugin, type AutoSaveStorage } from '@/actions/plugins/auto-save.plugin';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';

/** A form with one `name` field and an `auto_save` entry over `storage`, which a test types into. */
function setup(storage: AutoSaveStorage, triggers: ReadonlyArray<string | { trigger: string; debounce?: number }>) {
	const engine = createFormEngine({
		elements: [
			defineInput({
				value: anyValue,
				$type: 'input',
				schema: z.looseObject({ $type: z.literal('input'), name: z.string() }),
				metadata: { name: 'Input', category: 'input' },
				render: (_props: Record<string, unknown>) => null,
			}),
		],
		actions: [autoSavePlugin({ storage })],
	});
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm({
			id: 'draft',
			steps: [{ id: 'one', title: 'One', elements: [{ $type: 'input', name: 'name' }] }],
			actions: [{ $type: 'auto_save', id: 'draft', triggers }],
		}),
		host: { focus: vi.fn(), sync: vi.fn() },
	});
	runtime.mount();
	return { type: (value: string) => runtime.container.setValue('name', value) };
}

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe('the order of form_change saves', () => {
	/** A storage whose save of "ab" takes 500 ms and of anything else 10 ms, so the older save settles last, and that ignores its signal. */
	function outOfOrderStorage() {
		const state: { stored: unknown } = { stored: undefined };
		const storage: AutoSaveStorage = {
			save: async (_key, data) => {
				const { name } = data as { name: string };
				await new Promise((resolve) => setTimeout(resolve, name === 'ab' ? 500 : 10));
				state.stored = name;
			},
			load: () => null,
			remove: () => {},
		};
		return { storage, state };
	}

	test('The last change wins: the stored draft is "abc" when the save of "ab" is the slower one', async () => {
		const { storage, state } = outOfOrderStorage();
		const { type } = setup(storage, [{ trigger: 'form_change', debounce: 100 }]);

		type('ab');
		await vi.advanceTimersByTimeAsync(100);
		type('abc');
		await vi.advanceTimersByTimeAsync(2000);

		expect(state.stored).toBe('abc');
	});

	test('the last change wins without a debounce too: the saves of one entry never overlap', async () => {
		const { storage, state } = outOfOrderStorage();
		const { type } = setup(storage, ['form_change']);

		type('ab');
		type('abc');
		await vi.advanceTimersByTimeAsync(2000);

		expect(state.stored).toBe('abc');
	});
});
