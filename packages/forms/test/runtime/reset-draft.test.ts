import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { AutoSaveStorage } from '@/actions/plugins/auto-save.plugin';
import { setup } from './lifecycle-fixture';

describe('a reset after submit leaves no draft', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	test('auto_save on form_change and reset on form_submit_success store nothing after a successful submit', async () => {
		const { runtime, memory } = setup({
			actions: [
				{ $type: 'auto_save', id: 'draft', triggers: ['form_change'] },
				{ $type: 'reset', id: 'clear', triggers: ['form_submit_success'] },
			],
			defaults: { name: 'Ada', contacts: [{ email: 'a' }] },
		});
		runtime.container.setValue('name', 'Grace');
		await vi.advanceTimersByTimeAsync(10);
		expect(memory.get('autosave_lifecycle')).toMatchObject({ name: 'Grace' });

		expect(await runtime.submit()).toBe('submitted');
		await vi.advanceTimersByTimeAsync(2000);

		expect(runtime.container.getSnapshot().generation).toBe(1);
		expect(runtime.container.getValue('name')).toBe('Ada');
		expect(memory.has('autosave_lifecycle')).toBe(false);
	});

	test('a save still writing when the reset removes the draft finishes before the removal, so the draft stays removed', async () => {
		const memory = new Map<string, unknown>();
		const storage: AutoSaveStorage = {
			save: (key, data) =>
				new Promise<void>((resolve) => {
					setTimeout(() => {
						memory.set(key, data);
						resolve();
					}, 1000);
				}),
			load: (key) => memory.get(key) ?? null,
			remove: (key) => void memory.delete(key),
		};
		const { runtime } = setup({
			actions: [
				{ $type: 'auto_save', id: 'draft', triggers: [{ trigger: 'form_change', debounce: 800 }] },
				{ $type: 'reset', id: 'clear', triggers: ['form_submit_success'] },
			],
			defaults: { name: 'Ada', contacts: [{ email: 'a' }] },
			storage,
		});
		runtime.container.setValue('name', 'Grace');

		const outcome = runtime.submit();
		await vi.advanceTimersByTimeAsync(5000);

		expect(await outcome).toBe('submitted');
		expect(runtime.container.getSnapshot().generation).toBe(1);
		expect(memory.has('autosave_lifecycle')).toBe(false);
	});

	test('a save waiting for consent when the reset action removes the draft ends before the removal, so the draft stays removed', async () => {
		let consent: (granted: boolean) => void = () => {};
		const saved: unknown[] = [];
		const { runtime, memory } = setup({
			actions: [
				{ $type: 'auto_save', id: 'draft', triggers: ['form_change'] },
				{ $type: 'reset', id: 'clear', triggers: ['form_submit_success'] },
			],
			defaults: { name: 'Ada', contacts: [{ email: 'a' }] },
			shouldSave: () => new Promise<boolean>((resolve) => (consent = resolve)),
			storage: {
				save: (key, data) => void (saved.push(data), memory.set(key, data)),
				load: (key) => memory.get(key) ?? null,
				remove: (key) => void memory.delete(key),
			},
		});
		runtime.container.setValue('name', 'Grace');
		await vi.advanceTimersByTimeAsync(10);

		const outcome = runtime.submit();
		await vi.advanceTimersByTimeAsync(100);
		consent(true);
		await vi.advanceTimersByTimeAsync(5000);

		expect(await outcome).toBe('submitted');
		expect(memory.has('autosave_lifecycle')).toBe(false);
	});

	test('a save cancelled by a reset while it waited for consent never writes', async () => {
		let consent: (granted: boolean) => void = () => {};
		const saved: unknown[] = [];
		const { runtime, memory } = setup({
			actions: [{ $type: 'auto_save', id: 'draft', triggers: ['form_change'] }],
			defaults: { name: 'Ada', contacts: [{ email: 'a' }] },
			shouldSave: () => new Promise<boolean>((resolve) => (consent = resolve)),
			storage: {
				save: (key, data) => void (saved.push(data), memory.set(key, data)),
				load: (key) => memory.get(key) ?? null,
				remove: (key) => void memory.delete(key),
			},
		});
		runtime.container.setValue('name', 'Grace');
		await vi.advanceTimersByTimeAsync(10);
		runtime.container.reset();
		consent(true);
		await vi.advanceTimersByTimeAsync(5000);

		expect(saved).toEqual([]);
	});
});
