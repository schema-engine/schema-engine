import { describe, test, expect, expectTypeOf, beforeEach } from 'vitest';
import type { BuilderActionRuntimeContext } from '@/types';
import * as z from 'zod/mini';
import {
	formResetPlugin as createFormResetPlugin,
	FormResetActionSchema,
	FormResetWithoutConfirmActionSchema,
	type FormResetAction,
	type FormResetPluginConfig,
} from '@/actions/plugins/form-reset.plugin';
import { createFormEngine } from '@/engine/create-form-engine';
import { getAutoSaveDraftStorageKey } from '@/actions/plugins/auto-save.plugin';
import { createMockBuilderContext } from '../__tools';
import { MockAutoSaveStorage } from '../__tools/storage-utils';

let storage: MockAutoSaveStorage;

function createResetPlugin(config: Omit<FormResetPluginConfig, 'storage' | 'confirm'> = {}) {
	return createFormResetPlugin({ storage, confirm: () => true, ...config });
}

function createConfirmingResetPlugin(
	confirm: NonNullable<FormResetPluginConfig['confirm']>,
	config: Omit<FormResetPluginConfig, 'storage' | 'confirm'> = {},
) {
	return createFormResetPlugin({ storage, confirm, ...config });
}

describe('formResetPlugin overloads', () => {
	test('a config whose confirm may be undefined is accepted, and its registration is one of the two', () => {
		const config: FormResetPluginConfig = { storage: new MockAutoSaveStorage(), confirm: undefined };
		const registration = createFormResetPlugin(config);

		expectTypeOf(registration.schema).toEqualTypeOf<
			typeof FormResetActionSchema | typeof FormResetWithoutConfirmActionSchema
		>();
		expect(registration.$type).toBe('reset');
	});

	test('a config with a confirm keeps the schema that takes a confirmMessage, and one without it the schema that refuses it', () => {
		const storage = new MockAutoSaveStorage();

		expectTypeOf(createFormResetPlugin({ storage, confirm: () => true }).schema).toEqualTypeOf<
			typeof FormResetActionSchema
		>();
		expectTypeOf(createFormResetPlugin({ storage }).schema).toEqualTypeOf<
			typeof FormResetWithoutConfirmActionSchema
		>();
	});
});

describe('ResetPlugin', () => {
	beforeEach(() => {
		storage = new MockAutoSaveStorage();
	});

	describe('Schema Validation', () => {
		test('should validate valid reset action', () => {
			expect(FormResetActionSchema.parse({})).toEqual({});
		});

		test('should validate reset action with all optional fields', () => {
			const validAction = {
				description: 'Reset form to initial state',
				confirmMessage: 'Are you sure you want to reset?',
			};

			expect(FormResetActionSchema.parse(validAction)).toEqual(validAction);
		});

		test('has no resetToDefaults option: the container has one reset', () => {
			expect(Object.keys(FormResetActionSchema.shape)).toEqual(['description', 'confirmMessage']);
			expect(FormResetActionSchema.parse({ resetToDefaults: false })).toEqual({});
		});
	});

	describe('a confirmMessage the registration cannot honour', () => {
		const parse = (plugin: { schema: z.ZodMiniType }, actions: unknown[]) => {
			const engine = createFormEngine({ actions: [plugin as never] });
			return engine.validateForm({ id: 'f', steps: [{ id: 's', title: 'S', elements: [] }], actions });
		};

		test('is refused at confirmMessage when formResetPlugin was registered without confirm', () => {
			const plugin = createFormResetPlugin({ storage });

			expect(plugin.schema).toBe(FormResetWithoutConfirmActionSchema);
			expect(() => parse(plugin, [{ $type: 'reset', id: 'clear', confirmMessage: 'Clear the form?' }])).toThrow(
				/actions.*0.*confirmMessage.*confirm function/s,
			);
		});

		test('is accepted when formResetPlugin was registered with confirm', () => {
			const plugin = createConfirmingResetPlugin(() => true);

			expect(plugin.schema).toBe(FormResetActionSchema);
			expect(() =>
				parse(plugin, [{ $type: 'reset', id: 'clear', confirmMessage: 'Clear the form?' }]),
			).not.toThrow();
		});

		test('an entry without a confirmMessage parses either way', () => {
			expect(() => parse(createFormResetPlugin({ storage }), [{ $type: 'reset', id: 'clear' }])).not.toThrow();
		});

		test('never cancels the reset of an entry that asked nobody: execute without a confirm function fails by name', async () => {
			const plugin = createFormResetPlugin({ storage });
			const context = createMockBuilderContext({
				id: 'clear',
				$type: 'reset',
				enabled: true,
				confirmMessage: 'Clear?',
			} as FormResetAction);

			const result = await plugin.execute(context as never);

			expect(result).toMatchObject({
				success: false,
				error: expect.stringContaining('needs the confirm function'),
			});
		});
	});

	describe('Plugin Factory', () => {
		test('should create plugin with default configuration', () => {
			const plugin = createResetPlugin();

			expect(plugin.$type).toBe('reset');
			expect(plugin.schema).toBe(FormResetActionSchema);
			expect(plugin.metadata.defaultTriggers).toEqual(['form_submit_success']);
			expect(typeof plugin.execute).toBe('function');
		});
	});

	describe('Action Execution', () => {
		test('should execute successful reset action', async () => {
			let formResetCalled = false;

			const plugin = createResetPlugin({
				resetForm: (context) => {
					formResetCalled = true;
					context.form.reset();
				},
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
			};

			const context = createMockBuilderContext(action);

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(result.message).toBe('Form reset successfully');
			expect(result.shouldContinue).toBe(true);
			expect(formResetCalled).toBe(true);
		});

		test('should call custom reset handler', async () => {
			let customResetContext: BuilderActionRuntimeContext<FormResetAction> | undefined = undefined;

			const plugin = createResetPlugin({
				resetForm: (context) => {
					customResetContext = context;
				},
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
			};

			const context = createMockBuilderContext(action);

			await plugin.execute(context);

			expect(customResetContext).toBeTruthy();
		});

		test('should call onReset callback', async () => {
			let onResetContext: BuilderActionRuntimeContext<FormResetAction> | undefined = undefined;

			const plugin = createResetPlugin({
				onReset: (context) => {
					onResetContext = context;
				},
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
			};

			const context = createMockBuilderContext(action);

			await plugin.execute(context);

			expect(onResetContext).toBeTruthy();
		});

		test('should call clearDraft', async () => {
			let clearDraftFormId = '';

			const plugin = createResetPlugin({
				clearDraft: (formId) => {
					clearDraftFormId = formId;
				},
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
			};

			const context = createMockBuilderContext(action);

			await plugin.execute(context);

			expect(clearDraftFormId).toBe('test-form');
		});

		test('should handle confirmation dialog - confirmed', async () => {
			let confirmMessage = '';

			const plugin = createConfirmingResetPlugin((message) => {
				confirmMessage = message;
				return true;
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
				confirmMessage: 'Are you sure?',
			};

			const context = createMockBuilderContext(action);

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(confirmMessage).toBe('Are you sure?');
		});

		test('should handle confirmation dialog - cancelled', async () => {
			let confirmCalled = false;

			const plugin = createConfirmingResetPlugin(() => {
				confirmCalled = true;
				return false;
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
				confirmMessage: 'Are you sure?',
			};

			const context = createMockBuilderContext(action);

			const result = await plugin.execute(context);

			expect(result.success).toBe(false);
			expect(result.error).toBe('Reset cancelled by user');
			expect(result.shouldContinue).toBe(true);
			expect(confirmCalled).toBe(true);
		});

		test('should handle async confirmation dialog', async () => {
			let confirmMessage = '';

			const plugin = createConfirmingResetPlugin(async (message) => {
				confirmMessage = message;
				return new Promise((resolve) => {
					setTimeout(() => resolve(true), 10);
				});
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
				confirmMessage: 'Async confirm?',
			};

			const context = createMockBuilderContext(action);

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(confirmMessage).toBe('Async confirm?');
		});

		test('should not show confirmation without confirmMessage', async () => {
			let confirmCalled = false;

			const plugin = createConfirmingResetPlugin(() => {
				confirmCalled = true;
				return true;
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
			};

			const context = createMockBuilderContext(action);

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(confirmCalled).toBe(false);
		});

		test('should handle errors in custom handlers', async () => {
			const plugin = createResetPlugin({
				resetForm: () => {
					throw new Error('Custom reset failed');
				},
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
			};

			const context = createMockBuilderContext(action);

			const result = await plugin.execute(context);

			expect(result.success).toBe(false);
			expect(result.error).toBe('Custom reset failed');
			expect(result.shouldContinue).toBe(true);
		});

		test('should handle non-Error exceptions', async () => {
			const plugin = createResetPlugin({
				resetForm: () => {
					throw 'String error';
				},
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
			};

			const context = createMockBuilderContext(action);

			const result = await plugin.execute(context);

			expect(result.success).toBe(false);
			expect(result.error).toBe('Reset failed');
			expect(result.shouldContinue).toBe(true);
		});
	});

	describe('Integration', () => {
		test('should execute successfully with plugin', async () => {
			const plugin = createResetPlugin({
				onReset: () => {},
			});

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
				confirmMessage: undefined,
			};

			const context = createMockBuilderContext(action);

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(result.message).toBe('Form reset successfully');
		});

		test('should clear the auto-saved draft through the shared storage key', async () => {
			const storageKey = getAutoSaveDraftStorageKey('test-form');
			await storage.save(storageKey, { email: 'ada@example.com' });
			const plugin = createResetPlugin();

			const action: FormResetAction = {
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
			};

			const context = createMockBuilderContext(action);

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(await storage.load(storageKey)).toBeNull();
		});

		test('should clear the draft at its getStorageKey, not at the default key', async () => {
			const getStorageKey = (formId: string) => `contact-draft:${formId}`;
			await storage.save(getStorageKey('test-form'), { email: 'ada@example.com' });
			await storage.save(getAutoSaveDraftStorageKey('test-form'), { email: 'other@example.com' });
			const plugin = createResetPlugin({ getStorageKey });
			const context = createMockBuilderContext({
				id: 'test-reset',
				$type: 'reset',
				enabled: true,
			} as FormResetAction);

			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(await storage.load(getStorageKey('test-form'))).toBeNull();
			expect(await storage.load(getAutoSaveDraftStorageKey('test-form'))).toEqual({ email: 'other@example.com' });
		});
	});
});
