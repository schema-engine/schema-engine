import { vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, type CreateFormEngineOptions } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import type { AsyncRule } from '@/schemas/validation/types';
import { defineInput } from '@/types';
import { anyValue } from './any-value';

const input = defineInput({
	value: anyValue,
	$type: 'input',
	schema: z.looseObject({ $type: z.literal('input'), name: z.string() }),
	metadata: { name: 'Input', category: 'input' },
	render: (_props: Record<string, unknown>) => null,
});

/** A one-field form whose `handle` carries `rules`. */
export const asyncRuleForm = (rules: readonly Omit<AsyncRule, '$type'>[]) => ({
	id: 'signup',
	steps: [
		{
			id: 'account',
			title: 'Account',
			elements: [{ $type: 'input', name: 'handle', rules: rules.map((rule) => ({ $type: 'async', ...rule })) }],
		},
	],
});

/** Builds an engine with `options`, plus the `input` element of {@link asyncRuleForm}. */
export const asyncRuleEngine = (options: CreateFormEngineOptions = {}) =>
	createFormEngine({ elements: [input], ...options });

/** Submits `handle: value` through the runtime of an engine built with `options`. */
export async function submitAsyncRules(
	options: CreateFormEngineOptions,
	rules: readonly Omit<AsyncRule, '$type'>[],
	value = 'x',
) {
	const engine = asyncRuleEngine(options);
	const onSubmit = vi.fn();
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm(asyncRuleForm(rules)),
		host: { focus: () => {} },
		onSubmit,
	});
	const stop = runtime.mount();
	runtime.container.setValue('handle', value);
	const outcome = await runtime.submit();
	stop();
	return { outcome, snapshot: runtime.getSnapshot(), errors: runtime.container.getSnapshot().errors, onSubmit };
}
