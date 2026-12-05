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
	field:
		| { path: string; value: unknown; previous: unknown; valid: boolean | undefined; source: 'user' | 'program' }
		| undefined;
	signal: AbortSignal;
}

/** An engine with a `text` input, a `rows` array of `{ email }` rows and a `probe` action that records each run. */
export function setup({
	actions = [],
	steps,
	navigation,
	storage,
	shouldSave,
	defaults = { contacts: [{ email: 'a' }, { email: 'b' }] },
	mount = true,
	values,
	...options
}: {
	actions?: ReadonlyArray<Record<string, unknown> | ReadonlyArray<Record<string, unknown>>>;
	steps?: ReadonlyArray<Record<string, unknown>>;
	navigation?: 'linear' | 'free';
	storage?: AutoSaveStorage;
	/** The consent check of the `auto_save` action. */
	shouldSave?: () => boolean | Promise<boolean>;
	defaults?: Record<string, unknown>;
	mount?: boolean;
	/** The application's own schema for the submitted values. */
	values?: z.ZodMiniType;
} & Partial<Pick<CreateFormRuntimeOptions, 'onChange' | 'onActionResults' | 'onSubmit'>> = {}) {
	const runs: Run[] = [];
	/** The checks the `gate` rule holds, each resolving to the verdict `settle` gives. */
	const gate = {
		waiting: [] as Array<(valid: boolean) => void>,
		settle: (valid = true) => gate.waiting.splice(0).forEach((resolve) => resolve(valid)),
	};
	/** The runs of the `hold` action, which waits for `release()`, throws an `AbortError` when its signal aborted, and records whether the signal was aborted when it ended. */
	const held: Array<{ id: string; signal: AbortSignal; release: () => void; endedAborted?: boolean }> = [];
	/** What the `unmount_now` action calls: a test sets it to the function `runtime.mount()` returned. */
	const hooks: { unmount?: () => void } = {};
	const memory = new Map<string, unknown>();
	const draftStorage: AutoSaveStorage = storage ?? {
		save: (key, data) => void memory.set(key, data),
		load: (key) => memory.get(key) ?? null,
		remove: (key) => void memory.delete(key),
	};
	const engine = createFormEngine({
		validations: [
			{
				$type: 'gate',
				schema: z.object({ $type: z.literal('gate') }),
				metadata: { name: 'Gate' },
				category: 'generic',
				handler: () =>
					z.any().check(
						z.refine(
							() =>
								new Promise<boolean>((resolve) => {
									gate.waiting.push(resolve);
								}),
							'Not available',
						),
					),
			},
			{
				$type: 'boom',
				schema: z.object({ $type: z.literal('boom') }),
				metadata: { name: 'Boom' },
				category: 'generic',
				handler: () =>
					z.any().check(
						z.refine(() => {
							throw new Error('exploded');
						}),
					),
			},
		],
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
					field?: Run['field'];
					signal: AbortSignal;
				}) => {
					const { config, trigger, changed, invalid, field, signal } = context;
					runs.push({ id: config.id, trigger, changed, invalid, field, signal });
					return { success: true };
				},
			},
			{
				$type: 'set',
				schema: z.object({ name: z.string(), value: z.string() }),
				metadata: { name: 'Set' },
				execute: (context: {
					config: { name: string; value: string };
					form: { setValue: (name: string, value: unknown) => void };
				}) => {
					context.form.setValue(context.config.name, context.config.value);
					return { success: true };
				},
			},
			{
				$type: 'unmount_now',
				schema: z.object({}),
				metadata: { name: 'Unmount now' },
				execute: async (context: { config: { id: string }; trigger: string; signal: AbortSignal }) => {
					const { config, trigger, signal } = context;
					runs.push({
						id: config.id,
						trigger,
						changed: undefined,
						invalid: undefined,
						field: undefined,
						signal,
					});
					await Promise.resolve();
					hooks.unmount?.();
					return { success: true };
				},
			},
			{
				$type: 'reset_now',
				schema: z.object({}),
				metadata: { name: 'Reset now' },
				execute: (context: { form: { reset: () => void } }) => {
					context.form.reset();
					return { success: true };
				},
			},
			{
				$type: 'hold',
				schema: z.object({}),
				metadata: { name: 'Hold' },
				execute: async (context: { config: { id: string }; signal: AbortSignal }) => {
					const { config, signal } = context;
					const entry: (typeof held)[number] = { id: config.id, signal, release: () => {} };
					const released = new Promise<void>((resolve) => {
						entry.release = resolve;
					});
					signal.addEventListener('abort', () => entry.release(), { once: true });
					held.push(entry);
					await released;
					entry.endedAborted = signal.aborted;
					if (signal.aborted) throw new DOMException('Hold aborted', 'AbortError');
					return { success: true };
				},
			},
			autoSavePlugin({ storage: draftStorage, shouldSave }),
			formResetPlugin({ storage: draftStorage }),
		],
	});
	const raw = {
		id: 'lifecycle',
		...(navigation ? { navigation } : {}),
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
	};
	const host = { focus: vi.fn(), sync: vi.fn() };
	const runtime = createFormRuntime({
		engine,
		config: values ? engine.validateForm(raw, { values }) : engine.validateForm(raw),
		defaults,
		host,
		...options,
	});
	const stop = mount ? runtime.mount() : () => {};
	const ran = (id: string) => runs.filter((run) => run.id === id);
	return { runtime, runs, ran, stop, memory, held, host, hooks, gate };
}

export const probe = (id: string, triggers: ReadonlyArray<string | Record<string, unknown>>) => ({
	$type: 'probe',
	id,
	triggers,
});

export const tick = () => new Promise((resolve) => setTimeout(resolve, 10));
