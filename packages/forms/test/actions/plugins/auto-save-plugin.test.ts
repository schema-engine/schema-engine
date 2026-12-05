import { runInNewContext } from 'node:vm';
import { describe, test, expect, beforeEach } from 'vitest';
import type { BuilderActionRuntimeContext } from '@/types';
import {
	autoSavePlugin,
	type AutoSaveAction,
	AutoSaveActionSchema,
	type AutoSaveStorage,
} from '@/actions/plugins/auto-save.plugin';
import { createMockBuilderContext } from '../__tools';
import { MockAutoSaveStorage, createFailingStorage } from '../__tools/storage-utils';

describe('AutoSavePlugin', () => {
	let mockStorage: MockAutoSaveStorage;

	beforeEach(() => {
		mockStorage = new MockAutoSaveStorage();
	});

	describe('Schema Validation', () => {
		test('should validate valid auto-save action', () => {
			const validAction = {};

			expect(AutoSaveActionSchema.parse(validAction)).toEqual({
				includeSensitive: false,
			});
		});

		test('should validate auto-save action with all optional fields', () => {
			const fullAction = {
				description: 'Auto-save form data',
				storageKey: 'custom_key',
				includeSensitive: true,
			};

			expect(AutoSaveActionSchema.parse(fullAction)).toEqual(fullAction);
		});

		test('should default includeSensitive to false', () => {
			const action = {};

			const parsed = AutoSaveActionSchema.parse(action);
			expect(parsed.includeSensitive).toBe(false);
		});
	});

	describe('Plugin Factory', () => {
		test('should create plugin with explicit storage', () => {
			const plugin = autoSavePlugin({ storage: mockStorage });

			expect(plugin.$type).toBe('auto_save');
			expect(plugin.schema).toBe(AutoSaveActionSchema);
			expect(plugin.metadata.defaultTriggers).toEqual([{ trigger: 'form_change', debounce: 800 }]);
			expect(typeof plugin.execute).toBe('function');
		});
	});
	describe('Action Execution', () => {
		test('hands the signal of the run to the storage, so a superseded save can stop early', async () => {
			const received: Array<AbortSignal | undefined> = [];
			const plugin = autoSavePlugin({
				storage: {
					load: () => null,
					remove: () => {},
					save: (_key, _data, options) => void received.push(options?.signal),
				},
			});
			const action: AutoSaveAction = { id: 'a', $type: 'auto_save', includeSensitive: false };
			const context = createMockBuilderContext(action, { formData: { name: 'John' } });

			await plugin.execute(context);

			expect(received).toEqual([context.signal]);
		});

		test('lets a save that was cancelled surface as a cancellation, and does not report it to onError', async () => {
			const controller = new AbortController();
			const errors: string[] = [];
			const plugin = autoSavePlugin({
				storage: {
					load: () => null,
					remove: () => {},
					save: (_key, _data, options) =>
						new Promise<void>((_resolve, reject) => {
							options?.signal.addEventListener('abort', () =>
								reject(new DOMException('Aborted', 'AbortError')),
							);
						}),
				},
				onError: (error) => void errors.push(error),
			});
			const action: AutoSaveAction = { id: 'a', $type: 'auto_save', includeSensitive: false };
			const context = createMockBuilderContext(action, {
				formData: { name: 'John' },
				signal: controller.signal,
			});

			const running = plugin.execute(context);
			controller.abort();

			await expect(running).rejects.toMatchObject({ name: 'AbortError' });
			expect(errors).toEqual([]);
		});

		test('treats an AbortError from another realm as a cancellation too', async () => {
			const foreign: unknown = runInNewContext("Object.assign(new Error('Aborted'), { name: 'AbortError' })");
			expect(foreign instanceof Error).toBe(false);
			const controller = new AbortController();
			const errors: string[] = [];
			const plugin = autoSavePlugin({
				storage: {
					load: () => null,
					remove: () => {},
					save: (_key, _data, options) =>
						new Promise<void>((_resolve, reject) => {
							options?.signal.addEventListener('abort', () => reject(foreign));
						}),
				},
				onError: (error) => void errors.push(error),
			});
			const action: AutoSaveAction = { id: 'a', $type: 'auto_save', includeSensitive: false };
			const context = createMockBuilderContext(action, {
				formData: { name: 'John' },
				signal: controller.signal,
			});

			const running = plugin.execute(context);
			controller.abort();

			await expect(running).rejects.toBe(foreign);
			expect(errors).toEqual([]);
		});

		test('still reports an AbortError of a save nobody cancelled', async () => {
			const errors: string[] = [];
			const plugin = autoSavePlugin({
				storage: {
					load: () => null,
					remove: () => {},
					save: () => Promise.reject(new DOMException('Timed out', 'AbortError')),
				},
				onError: (error) => void errors.push(error),
			});
			const action: AutoSaveAction = { id: 'a', $type: 'auto_save', includeSensitive: false };
			const context = createMockBuilderContext(action, { formData: { name: 'John' } });

			const result = await plugin.execute(context);

			expect(result.success).toBe(false);
			expect(errors).toEqual(['Timed out']);
		});

		test('should execute successful auto-save action', async () => {
			const plugin = autoSavePlugin({ storage: mockStorage });

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
				includeSensitive: false,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(result.message).toBe('Form data auto-saved to autosave_test-form');
			expect(result.shouldContinue).toBe(true);
		});

		test('should save data to storage with default key', async () => {
			const plugin = autoSavePlugin({ storage: mockStorage });

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			await plugin.execute(context);

			const savedData = mockStorage.getStoredData('autosave_test-form');
			expect(savedData).toEqual({
				field1: 'value1',
				name: 'John',
				email: 'john@example.com',
				preferences: { theme: 'dark' },
			});
		});

		test('should use custom storage key', async () => {
			const plugin = autoSavePlugin({ storage: mockStorage });

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
				storageKey: 'custom_storage_key',
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			await plugin.execute(context);

			const savedData = mockStorage.getStoredData('custom_storage_key');
			expect(savedData).toEqual({
				field1: 'value1',
				name: 'John',
				email: 'john@example.com',
				preferences: { theme: 'dark' },
			});
			expect(mockStorage.getStoredData('autosave_test-form')).toBeUndefined();
		});

		test('should use custom storage key generator', async () => {
			const plugin = autoSavePlugin({
				storage: mockStorage,
				getStorageKey: (context) => `generated_${context.formId}_${context.currentStep}`,
			});

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			await plugin.execute(context);

			const savedData = mockStorage.getStoredData('generated_test-form_0');
			expect(savedData).toEqual({
				field1: 'value1',
				name: 'John',
				email: 'john@example.com',
				preferences: { theme: 'dark' },
			});
		});

		test('should prefer action storageKey over generator', async () => {
			const plugin = autoSavePlugin({
				storage: mockStorage,
				getStorageKey: (context) => `generated_${context.formId}`,
			});

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
				storageKey: 'action_key',
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			await plugin.execute(context);

			const savedData = mockStorage.getStoredData('action_key');
			expect(savedData).toEqual({
				field1: 'value1',
				name: 'John',
				email: 'john@example.com',
				preferences: { theme: 'dark' },
			});
			expect(mockStorage.getStoredData('generated_test-form')).toBeUndefined();
		});

		test('should filter sensitive data by default', async () => {
			const plugin = autoSavePlugin({ storage: mockStorage });

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			await plugin.execute(context);

			const savedData = mockStorage.getStoredData('autosave_test-form') as Record<string, any>;
			expect(savedData.password).toBeUndefined();
			expect(savedData.name).toBe('John');
			expect(savedData.email).toBe('john@example.com');
		});

		test('should include sensitive data when specified', async () => {
			const plugin = autoSavePlugin({ storage: mockStorage });

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
				includeSensitive: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			await plugin.execute(context);

			const savedData = mockStorage.getStoredData('autosave_test-form') as Record<string, any>;
			expect(savedData.password).toBe('secret123');
			expect(savedData.name).toBe('John');
			expect(savedData.email).toBe('john@example.com');
		});

		test('should call onSave handler when provided', async () => {
			let savedData: unknown = null;
			let savedContext: BuilderActionRuntimeContext<AutoSaveAction> | null = null;

			const plugin = autoSavePlugin({
				storage: mockStorage,
				onSave: (data, context) => {
					savedData = data;
					savedContext = context;
				},
			});

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			await plugin.execute(context);

			expect(savedData).toEqual({
				field1: 'value1',
				name: 'John',
				email: 'john@example.com',
				preferences: { theme: 'dark' },
			});
			expect(savedContext).not.toBeNull();
			expect(savedContext).toMatchObject({
				formId: context.formId,
				formData: context.formData,
			});
		});

		test('should handle empty form data', async () => {
			const plugin = autoSavePlugin({ storage: mockStorage });

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {},
			});

			const result = await plugin.execute(context);

			expect(result.success).toBe(false);
			expect(result.error).toBe('No form data available for auto-save');
			expect(result.shouldContinue).toBe(true);
		});

		test('should skip storage writes when permission is denied', async () => {
			const plugin = autoSavePlugin({ storage: mockStorage, shouldSave: () => false });
			const action: AutoSaveAction = { id: 'test-autosave', $type: 'auto_save', enabled: true };

			const result = await plugin.execute(createMockBuilderContext(action, { formData: { name: 'Ada' } }));

			expect(result.success).toBe(true);
			expect(mockStorage.getAllKeys()).toEqual([]);
		});

		test('should handle storage errors', async () => {
			const failingStorage = createFailingStorage('Storage failed');

			let errorMessage = '';
			let errorContext: BuilderActionRuntimeContext<AutoSaveAction> | null = null;

			const plugin = autoSavePlugin({
				storage: failingStorage,
				onError: (error, context) => {
					errorMessage = error;
					errorContext = context;
				},
			});

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			const result = await plugin.execute(context);

			expect(result.success).toBe(false);
			expect(result.error).toBe('Storage failed');
			expect(result.shouldContinue).toBe(true);
			expect(errorMessage).toBe('Storage failed');
			expect(errorContext).not.toBeNull();
			expect(errorContext).toMatchObject({
				formId: context.formId,
				formData: context.formData,
			});
		});

		test('should handle async onSave handler', async () => {
			let asyncSaveCalled = false;

			const plugin = autoSavePlugin({
				storage: mockStorage,
				onSave: async () => {
					await new Promise((resolve) => setTimeout(resolve, 10));
					asyncSaveCalled = true;
				},
			});

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(asyncSaveCalled).toBe(true);
		});

		test('should handle async onError handler', async () => {
			const failingStorage = createFailingStorage('Async storage error');

			let asyncErrorCalled = false;

			const plugin = autoSavePlugin({
				storage: failingStorage,
				onError: async () => {
					await new Promise((resolve) => setTimeout(resolve, 10));
					asyncErrorCalled = true;
				},
			});

			const action: AutoSaveAction = {
				id: 'test-autosave',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			const result = await plugin.execute(context);

			expect(result.success).toBe(false);
			expect(asyncErrorCalled).toBe(true);
		});
	});

	describe('Integration', () => {
		test('should execute successfully with custom storage', async () => {
			const plugin = autoSavePlugin({ storage: mockStorage });

			const action: AutoSaveAction = {
				id: 'integration-test',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(mockStorage.getAllKeys()).toContain('autosave_test-form');
		});

		test('should work with different storage backends', async () => {
			const memoryStorage = new MockAutoSaveStorage();
			const apiCalls: Array<{ key: string; data: any }> = [];

			const apiStorage: AutoSaveStorage = {
				save: async (key: string, data: unknown) => {
					apiCalls.push({ key, data });
				},
				load: async () => null,
				remove: async () => {},
			};

			const memoryPlugin = autoSavePlugin({ storage: memoryStorage });
			const apiPlugin = autoSavePlugin({ storage: apiStorage });

			const action: AutoSaveAction = {
				id: 'memory-test',
				$type: 'auto_save',
				enabled: true,
			};

			const context = createMockBuilderContext(action, {
				formData: {
					field1: 'value1',
					name: 'John',
					email: 'john@example.com',
					preferences: { theme: 'dark' },
					password: 'secret123',
				},
			});

			await memoryPlugin.execute(context);

			expect(memoryStorage.getAllKeys()).toContain('autosave_test-form');

			await apiPlugin.execute(context);

			expect(apiCalls).toHaveLength(1);
			expect(apiCalls[0].key).toBe('autosave_test-form');
		});
	});
});
