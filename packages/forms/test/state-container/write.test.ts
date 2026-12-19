import { afterEach, describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { documentElements } from '../derivations/document-engine';

const engine = createFormEngine({ elements: documentElements });
const config = engine.validateForm({
	id: 'write',
	validationMode: 'onChange',
	steps: [
		{
			id: 'one',
			title: 'One',
			elements: [
				{ $type: 'input', name: 'title', rules: [{ $type: 'required' }] },
				{ $type: 'number', name: 'toggle' },
				{
					$type: 'arrayElements',
					name: 'rows',
					elements: [
						{ $type: 'number', name: 'amount' },
						{ $type: 'number', name: 'count' },
					],
				},
			],
		},
	],
});

const start = (defaults: Record<string, unknown> = {}) => {
	const { container } = createFormRuntime({ engine, config, defaults, host: { focus: vi.fn(), sync: vi.fn() } });
	const changes = vi.fn();
	container.subscribe(changes);
	return { container, changes };
};

const rowIds = (container: ReturnType<typeof start>['container']) => container.getSnapshot().rowIds.rows ?? [];

afterEach(() => vi.restoreAllMocks());

describe('write', () => {
	test('applies every entry as one change, and a list takes the array as new rows', () => {
		const { container, changes } = start({ title: 'old', rows: [{ amount: 1 }] });
		const before = rowIds(container);

		container.write([
			{ path: 'title', value: 'new' },
			{ path: 'toggle', value: 1 },
			{ path: 'rows', value: [{ amount: 1 }, { amount: 2 }] },
		]);

		expect(changes).toHaveBeenCalledTimes(1);
		expect(container.getSnapshot().values).toEqual({
			title: 'new',
			toggle: 1,
			rows: [{ amount: 1 }, { amount: 2 }],
		});
		expect(rowIds(container)).toHaveLength(2);
		expect(rowIds(container)).not.toContain(before[0]);
	});

	test('takes a row an earlier entry made', () => {
		const { container } = start();

		container.write([
			{ path: 'rows', value: [{ amount: 1 }] },
			{ path: 'rows.0.amount', value: 5 },
		]);

		expect(container.getValue('rows')).toEqual([{ amount: 5 }]);
	});

	test.each([
		['a reserved segment', '__proto__', 'reserved-segment'],
		['a row the list does not have', 'rows.3.amount', 'missing-row'],
	])('writes nothing when an entry names %s', (_, path, reason) => {
		const { container, changes } = start({ title: 'old' });

		expect(() =>
			container.write([
				{ path: 'title', value: 'new' },
				{ path, value: 1 },
			]),
		).toThrow(expect.objectContaining({ reason }));

		expect(container.getValue('title')).toBe('old');
		expect(changes).not.toHaveBeenCalled();
	});

	test('validates what it changed, as a write of each path would', async () => {
		const { container } = start({ title: 'old' });

		container.write([{ path: 'title', value: '' }]);

		await expect.poll(() => Object.keys(container.getSnapshot().errors)).toEqual(['title']);
	});

	test('gives back an undo that restores the values and the rows as one change', () => {
		const { container, changes } = start({ title: 'old', rows: [{ amount: 1 }] });
		const undo = container.write([
			{ path: 'title', value: 'new' },
			{ path: 'toggle', value: 1 },
			{ path: 'rows', value: [] },
		]);
		changes.mockClear();

		undo();

		expect(changes).toHaveBeenCalledTimes(1);
		expect(container.getValue('title')).toBe('old');
		expect(container.getValue('toggle')).toBeUndefined();
		expect(container.getValue('rows')).toEqual([{ amount: 1 }]);
	});

	test('undoes in reverse, so a path written twice gets what it held first', () => {
		const { container } = start({ title: 'old' });

		container.write([
			{ path: 'title', value: 'a' },
			{ path: 'title', value: 'b' },
		])();

		expect(container.getValue('title')).toBe('old');
	});

	test('undoes what is left when a row it wrote was removed since', () => {
		const { container } = start({ title: 'old', rows: [{ amount: 1 }] });
		const undo = container.write([
			{ path: 'title', value: 'new' },
			{ path: 'rows.0.amount', value: 9 },
		]);
		container.fieldArray('rows').remove(0);

		undo();

		expect(container.getValue('title')).toBe('old');
		expect(container.getValue('rows')).toEqual([]);
	});
});
