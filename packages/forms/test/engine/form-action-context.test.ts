import { afterEach, describe, expect, test, vi } from 'vitest';
import { buildFormActionContext } from '@/engine/form-action-context';

const form = {
	reset: () => undefined,
	setValue: () => undefined,
	getValue: () => undefined,
	validate: async () => ({ outcome: 'passed' as const }),
	checkValidity: async () => true,
};
const fetch = async () => new Response(null);

describe('buildFormActionContext', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	test('reports the start of the step it is given and the time since, beside the time since the form was created', () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000);
		const input = {
			config: { id: 'contact' },
			values: { email: 'person@example.com' },
			formState: { isValid: true, errors: {}, touched: { email: true }, submitCount: 2 },
			step: { id: 'second', position: 1, total: 2, startedAt: 950 },
			mountedAt: 900,
			form,
			fetch,
		};

		const context = buildFormActionContext(input);
		vi.advanceTimersByTime(50);
		const later = buildFormActionContext(input);

		expect(context.formData).toEqual(input.values);
		expect([context.stepId, context.currentStep, context.totalSteps]).toEqual(['second', 1, 2]);
		expect(context.metadata).toEqual({ stepStartTime: 950, stepTime: 50, totalFormTime: 100, userInteractions: 3 });
		expect(later.metadata).toEqual({ stepStartTime: 950, stepTime: 100, totalFormTime: 150, userInteractions: 3 });
	});

	test('counts each touched field by path as one interaction', () => {
		const context = buildFormActionContext({
			config: { id: 'contact' },
			values: {},
			formState: {
				isValid: true,
				errors: {},
				touched: {
					'address.street': true,
					'address.city': true,
					'address.zip': false,
					'contacts.0.email': true,
				},
				submitCount: 1,
			},
			step: { id: 'main', position: 0, total: 1, startedAt: 1_900 },
			mountedAt: 1_800,
			form,
			fetch,
		});

		expect(context.metadata.userInteractions).toBe(4);
	});

	test('hands the dirty map of the form state it is given to the context as it is', () => {
		const dirty = { 'address.street': true, 'contacts.0.email': true } as const;
		const context = buildFormActionContext({
			config: { id: 'contact' },
			values: {},
			formState: { isValid: true, errors: {}, touched: {}, dirty, submitCount: 0 },
			step: { id: 'main', position: 0, total: 1, startedAt: 1_900 },
			mountedAt: 1_900,
			form,
			fetch,
		});

		expect(context.dirty).toBe(dirty);
	});

	test('gives the context an empty, frozen dirty map when the form state has none', () => {
		const context = buildFormActionContext({
			config: { id: 'contact' },
			values: {},
			formState: { isValid: true, errors: {}, touched: {}, submitCount: 0 },
			step: { id: 'main', position: 0, total: 1, startedAt: 1_900 },
			mountedAt: 1_900,
			form,
			fetch,
		});

		expect(context.dirty).toEqual({});
		expect(Object.isFrozen(context.dirty)).toBe(true);
	});

	test('reports the isValid of the form state it is given, never one recomputed from the errors', () => {
		const input = {
			config: { id: 'contact' },
			values: {},
			step: { id: 'main', position: 0, total: 1, startedAt: 1_900 },
			mountedAt: 1_900,
			form,
			fetch,
		};

		const pristine = buildFormActionContext({
			...input,
			formState: { isValid: true, errors: {}, touched: {}, submitCount: 0 },
		});
		const failed = buildFormActionContext({
			...input,
			formState: {
				isValid: false,
				errors: {
					email: {
						type: 'validation',
						source: 'validation',
						message: 'Required',
						all: [{ type: 'validation', source: 'validation', message: 'Required' }],
					},
				},
				touched: {},
				submitCount: 0,
			},
		});

		const nested = buildFormActionContext({
			...input,
			formState: {
				isValid: false,
				errors: {
					'contacts.1.email': {
						type: 'validation',
						source: 'validation',
						message: 'Invalid',
						all: [{ type: 'validation', source: 'validation', message: 'Invalid' }],
					},
				},
				touched: {},
				submitCount: 0,
			},
		});
		const formLevel = buildFormActionContext({
			...input,
			formState: {
				isValid: false,
				errors: {
					'': {
						type: 'server',
						source: 'validation',
						message: 'Try later',
						all: [{ type: 'server', source: 'validation', message: 'Try later' }],
					},
				},
				touched: {},
				submitCount: 0,
			},
		});

		expect(pristine.isValid).toBe(true);
		expect(failed.isValid).toBe(false);
		expect(nested.isValid).toBe(false);
		expect(formLevel.isValid).toBe(false);
		expect(nested.errors['contacts.1.email']).toEqual({
			type: 'validation',
			source: 'validation',
			message: 'Invalid',
			all: [{ type: 'validation', source: 'validation', message: 'Invalid' }],
		});
	});

	test('takes isValid from the form state even when its errors say otherwise', () => {
		const error = {
			type: 'warning-only',
			source: 'validation' as const,
			all: [{ type: 'warning-only', source: 'validation' as const }],
		};
		const context = buildFormActionContext({
			config: { id: 'contact' },
			values: {},
			step: { id: 'main', position: 0, total: 1, startedAt: 1_900 },
			mountedAt: 1_900,
			form,
			fetch,
			formState: { isValid: true, errors: { email: error }, touched: {}, submitCount: 0 },
		});

		expect(context.isValid).toBe(true);
	});
});
