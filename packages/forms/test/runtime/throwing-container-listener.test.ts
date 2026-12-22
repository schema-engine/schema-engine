import { expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { logger } from '@/lib/logger';
import { createFormRuntime } from '@/runtime';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';

test('a container subscriber registered before mount that throws keeps neither onChange nor form_change from running', async () => {
	const error = vi.spyOn(logger, 'error').mockImplementation(() => logger);
	const changes: unknown[] = [];
	const onChange = vi.fn();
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
		actions: [
			{
				$type: 'record',
				schema: z.object({}),
				metadata: { name: 'Record' },
				execute: async (context: { trigger: string }) => {
					changes.push(context.trigger);
					return { success: true };
				},
			},
		],
	});
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm({
			id: 'throwing',
			steps: [{ id: 'one', title: 'One', elements: [{ $type: 'input', name: 'name' }] }],
			actions: [{ $type: 'record', id: 'record', triggers: ['form_change'] }],
		}),
		host: { focus: vi.fn() },
		onChange,
	});
	const boom = new Error('boom');
	runtime.container.subscribe(() => {
		throw boom;
	});
	runtime.mount();

	runtime.container.setValue('name', 'Ada');

	await vi.waitFor(() => expect(changes).toEqual(['form_change']));
	expect(onChange).toHaveBeenCalledWith({ name: 'Ada' });
	expect(error).toHaveBeenCalledWith(expect.stringContaining('subscriber'), boom);
	error.mockRestore();
});
