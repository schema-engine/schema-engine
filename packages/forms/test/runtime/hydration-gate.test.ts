import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import {
	autoSavePlugin,
	getAutoSaveDraftStorageKey,
	loadDraft,
	type AutoSaveStorage,
} from '@/actions/plugins/auto-save.plugin';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';
import { defineAction, type ActionConfigBase } from '@schema-engine/actions';
import type { BuilderActionBaseContext, FormActionTrigger } from '@/index';

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

const KEY = getAutoSaveDraftStorageKey('draft');

/**
 * A remote draft store whose loads, and with `holdSaves` its saves, answer only when the test releases them, with what
 * the store holds when they answer, as a server reads or writes a document when it answers and not when it was asked.
 */
function remoteStorage(initial?: Record<string, unknown>, { holdSaves = false } = {}) {
	const documents = new Map<string, unknown>(initial ? [[KEY, initial]] : []);
	const loads: Array<() => void> = [];
	const heldSaves: Array<() => void> = [];
	const saves: unknown[] = [];
	const storage: AutoSaveStorage = {
		save: (key, data) => {
			saves.push(data);
			if (!holdSaves) return void documents.set(key, data);
			return new Promise<void>((resolve) =>
				heldSaves.push(() => {
					documents.set(key, data);
					resolve();
				}),
			);
		},
		load: (key) => new Promise((resolve) => loads.push(() => resolve(documents.get(key) ?? null))),
		remove: (key) => void documents.delete(key),
	};
	return {
		storage,
		saves,
		stored: () => documents.get(KEY),
		pendingLoads: () => loads.length,
		releaseLoad: () => loads.shift()?.(),
		releaseSave: () => heldSaves.shift()?.(),
	};
}

/** A form with `name` and `message`, a `restore` entry on `form_mount` that reads the draft with `loadDraft`, and `auto_save`. */
function createForm(storage: AutoSaveStorage, { restore = true } = {}) {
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
			autoSavePlugin({ storage }),
			defineFormAction<ActionConfigBase<'restore_draft'>>({
				$type: 'restore_draft',
				schema: z.object({}),
				metadata: { name: 'Restore the draft', defaultTriggers: ['form_mount'] },
				execute: async ({ formId, form, signal }) => {
					const draft = await loadDraft(storage, getAutoSaveDraftStorageKey(formId));
					signal.throwIfAborted();
					for (const [name, value] of Object.entries(draft ?? {})) {
						if (!form.getValue(name)) form.setValue(name, value);
					}
					return { success: true };
				},
			}),
		],
	});
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm({
			id: 'draft',
			steps: [
				{
					id: 'one',
					title: 'One',
					elements: [
						{ $type: 'input', name: 'name' },
						{ $type: 'input', name: 'message' },
					],
				},
			],
			actions: [
				...(restore ? [{ $type: 'restore_draft', id: 'restore', triggers: ['form_mount'] }] : []),
				{ $type: 'auto_save', id: 'save', triggers: [{ trigger: 'form_change', debounce: 800 }] },
			],
		}),
		host: { focus: vi.fn(), sync: vi.fn() },
	});
	return runtime;
}

describe('the form_change actions wait for the form_mount actions of the mount', () => {
	test('a draft that is still loading is not overwritten by a debounced auto_save of the same key', async () => {
		const remote = remoteStorage({ name: 'Ada', message: '' });
		const runtime = createForm(remote.storage);
		runtime.mount();
		await vi.advanceTimersByTimeAsync(0);
		expect(remote.pendingLoads()).toBe(1);

		runtime.container.setValue('message', 'new');
		await vi.advanceTimersByTimeAsync(800);
		remote.releaseLoad();
		await vi.advanceTimersByTimeAsync(0);
		expect(runtime.container.getValue('name')).toBe('Ada');

		await vi.advanceTimersByTimeAsync(800);
		expect(remote.stored()).toEqual({ name: 'Ada', message: 'new' });
	});

	test('a change made while the draft loads is saved once, after the load, with the restored values', async () => {
		const remote = remoteStorage({ name: 'Ada', message: '' });
		const runtime = createForm(remote.storage);
		runtime.mount();
		await vi.advanceTimersByTimeAsync(0);

		runtime.container.setValue('message', 'n');
		await vi.advanceTimersByTimeAsync(500);
		runtime.container.setValue('message', 'new');
		await vi.advanceTimersByTimeAsync(5000);
		expect(remote.saves).toEqual([]);

		remote.releaseLoad();
		await vi.advanceTimersByTimeAsync(800);
		expect(remote.saves).toEqual([{ name: 'Ada', message: 'new' }]);
	});

	test('a load that starts while a save of the same key is on its way reads what that save wrote', async () => {
		const remote = remoteStorage({ name: 'Ada', message: 'old' }, { holdSaves: true });
		const first = createForm(remote.storage, { restore: false });
		const unmountFirst = first.mount();
		first.container.setValue('message', 'typed');
		unmountFirst();
		expect(remote.saves).toEqual([{ name: undefined, message: 'typed' }]);

		const second = createForm(remote.storage);
		second.mount();
		await vi.advanceTimersByTimeAsync(0);
		expect(remote.pendingLoads()).toBe(0);

		remote.releaseSave();
		await vi.advanceTimersByTimeAsync(0);
		expect(remote.pendingLoads()).toBe(1);
		remote.releaseLoad();
		await vi.advanceTimersByTimeAsync(0);
		expect(second.container.getValue('message')).toBe('typed');
	});

	test('a form_mount cut by an unmount holds the changes until its retry on the next mount has settled', async () => {
		const remote = remoteStorage({ name: 'Ada', message: '' });
		const runtime = createForm(remote.storage);
		const unmount = runtime.mount();
		await vi.advanceTimersByTimeAsync(0);
		runtime.container.setValue('message', 'new');
		unmount();
		runtime.mount();

		remote.releaseLoad();
		await vi.advanceTimersByTimeAsync(0);
		expect(remote.pendingLoads()).toBe(1);
		await vi.advanceTimersByTimeAsync(5000);
		expect(remote.saves).toEqual([]);

		remote.releaseLoad();
		await vi.advanceTimersByTimeAsync(800);
		expect(runtime.container.getValue('name')).toBe('Ada');
		expect(remote.saves).toEqual([{ name: 'Ada', message: 'new' }]);
	});

	test('a form removed before its form_mount actions settled saves nothing of what changed meanwhile', async () => {
		const remote = remoteStorage({ name: 'Ada', message: '' });
		const runtime = createForm(remote.storage);
		const unmount = runtime.mount();
		await vi.advanceTimersByTimeAsync(0);
		runtime.container.setValue('message', 'new');
		unmount();

		remote.releaseLoad();
		await vi.advanceTimersByTimeAsync(5000);
		expect(remote.saves).toEqual([]);
		expect(remote.stored()).toEqual({ name: 'Ada', message: '' });
	});

	test('a form with no form_mount actions runs its form_change actions at once', async () => {
		const remote = remoteStorage();
		const runtime = createForm(remote.storage, { restore: false });
		runtime.mount();
		runtime.container.setValue('message', 'new');
		await vi.advanceTimersByTimeAsync(800);
		expect(remote.saves).toEqual([{ name: undefined, message: 'new' }]);
	});
});

describe('loadDraft', () => {
	test('reads a synchronous storage at once', async () => {
		const storage: AutoSaveStorage = { save: () => {}, load: () => ({ name: 'Ada' }), remove: () => {} };
		await expect(loadDraft(storage, KEY)).resolves.toEqual({ name: 'Ada' });
	});
});
