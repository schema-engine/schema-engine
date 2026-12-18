import { describe, expect, test, vi } from 'vitest';
import { createFormRuntime } from '@/runtime';
import { selectFieldTakesPart } from '@/state-container';
import { documentElements } from '../derivations/document-engine';
import { createFormEngine } from '@/engine/create-form-engine';

const engine = createFormEngine({ elements: documentElements });
const config = engine.validateForm({
	id: 'takes-part',
	steps: [
		{
			id: 'one',
			title: 'One',
			elements: [
				{ $type: 'number', name: 'toggle' },
				{
					$type: 'number',
					name: 'shy',
					constraints: [{ $type: 'hide', field: '$.toggle', operator: 'equals', value: 1 }],
				},
				{ $type: 'arrayElements', name: 'rows', elements: [{ $type: 'number', name: 'amount' }] },
			],
		},
	],
});

const start = (defaults: Record<string, unknown> = {}) =>
	createFormRuntime({ engine, config, defaults, host: { focus: vi.fn(), sync: vi.fn() } });

describe('whether a field takes part', () => {
	test('is true for a field the constraints show and false for one they hide', () => {
		const runtime = start({ toggle: 0 });
		expect(selectFieldTakesPart(runtime.container.getSnapshot(), 'shy')).toBe(true);
		runtime.container.setValue('toggle', 1);
		expect(selectFieldTakesPart(runtime.container.getSnapshot(), 'shy')).toBe(false);
	});

	test('is false for a field inside a row that was removed, and true for one in a row that is left', () => {
		const runtime = start({ rows: [{ amount: 1 }, { amount: 2 }] });
		expect(selectFieldTakesPart(runtime.container.getSnapshot(), 'rows.1.amount')).toBe(true);
		runtime.container.setValue('rows', [{ amount: 1 }]);
		expect(selectFieldTakesPart(runtime.container.getSnapshot(), 'rows.1.amount')).toBe(false);
		expect(selectFieldTakesPart(runtime.container.getSnapshot(), 'rows.0.amount')).toBe(true);
	});

	test('reads a digit-only segment as a row only under an array, so an id such as 2026 takes part with no value', () => {
		const snapshot = start({ rows: [{ amount: 1 }] }).container.getSnapshot();
		expect(selectFieldTakesPart(snapshot, '2026')).toBe(true);
		expect(selectFieldTakesPart(snapshot, 'toggle.2026')).toBe(true);
		expect(selectFieldTakesPart(snapshot, 'rows.2026.amount')).toBe(false);
		expect(selectFieldTakesPart(snapshot, 'rows.0.2026')).toBe(true);
	});
});
