import { vi } from 'vitest';
import * as z from 'zod/mini';
import { autoSavePlugin, type AutoSaveStorage } from '@/actions/plugins/auto-save.plugin';
import { formResetPlugin } from '@/actions/plugins/form-reset.plugin';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import type { CreateFormRuntimeOptions } from '@/runtime';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';

/** What the probe action saw of one run. */
export interface Run {
	id: string;
	trigger: string;
	changed: readonly string[] | undefined;
	invalid: readonly string[] | undefined;
	signal: AbortSignal;
}

/** An engine with a `text` input, a `rows` array of `{ email }` rows and a `probe` action that records each run. */
export function setup({
	actions = [],
	steps,
	storage,
	defaults = { contacts: [{ email: 'a' }, { email: 'b' }] },
	mount = true,
	...options
}: {
	actions?: ReadonlyArray<Record<string, unknown>>;
	steps?: ReadonlyArray<Record<string, unknown>>;
	storage?: AutoSaveStorage;
	defaults?: Record<string, unknown>;
	mount?: boolean;
} & Partial<Pick<CreateFormRuntimeOptions, 'onChange' | 'onActionResults' | 'onSubmit'>> = {}) {
	const runs: Run[] = [];
	const memory = new Map<string, unknown>();
	const draftStorage: AutoSaveStorage = storage ?? {
		save: (key, data) => void memory.set(key, data),
		load: (key) => memory.get(key) ?? null,
		remove: (key) => void memory.delete(key),
	};
	const engine = createFormEngine({
		elements: [
			defineInput({
				value: anyValue,
				$type: 'text',
				schema: z.looseObject({ $type: z.literal('text'), name: z.string() }),
				metadata: { name: 'Text', category: 'input' },
				render: (_props: Record<string, unknown>) => null,
			}),
			defineInput({
				childPaths: [{ keys: ['elements'], list: true }],
				$type: 'rows',
				containerKind: 'array',
				schema: z.looseObject({
					$type: z.literal('rows'),
					name: z.string(),
					elements: z.optional(z.array(z.looseObject({ $type: z.string() }))),
				}),
				metadata: { name: 'Rows', category: 'input' },
				render: (_props: Record<string, unknown>) => null,
			}),
		],
		actions: [
			{
				$type: 'probe',
				schema: z.object({}),
				metadata: { name: 'Probe' },
				execute: (context: {
					trigger: string;
					config: { id: string };
					changed?: readonly string[];
					invalid?: readonly string[];
					signal: AbortSignal;
				}) => {
					const { config, trigger, changed, invalid, signal } = context;
					runs.push({ id: config.id, trigger, changed, invalid, signal });
					return { success: true };
				},
			},
			autoSavePlugin({ storage: draftStorage }),
			formResetPlugin({ storage: draftStorage }),
		],
	});
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm({
			id: 'lifecycle',
			steps: steps ?? [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{ $type: 'text', name: 'name' },
						{
							$type: 'rows',
							name: 'contacts',
							elements: [{ $type: 'text', name: 'email', rules: [{ $type: 'required' }] }],
						},
					],
				},
			],
			actions,
		}),
		defaults,
		host: { focus: vi.fn(), sync: vi.fn() },
		...options,
	});
	const stop = mount ? runtime.mount() : () => {};
	const ran = (id: string) => runs.filter((run) => run.id === id);
	return { runtime, runs, ran, stop, memory };
}

export const probe = (id: string, triggers: ReadonlyArray<string | Record<string, unknown>>) => ({
	$type: 'probe',
	id,
	triggers,
});

export const tick = () => new Promise((resolve) => setTimeout(resolve, 10));
