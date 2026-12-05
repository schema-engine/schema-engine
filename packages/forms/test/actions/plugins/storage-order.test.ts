import { describe, expect, test } from 'vitest';
import type { AutoSaveStorage } from '@/actions/plugins/auto-save.plugin';
import { inStorageOrder } from '@/actions/plugins/storage-order';

const storage = (): AutoSaveStorage => ({ save: () => {}, load: () => null, remove: () => {} });

function gate() {
	let open!: () => void;
	const opened = new Promise<void>((resolve) => {
		open = resolve;
	});
	return { opened, open };
}

describe('inStorageOrder', () => {
	test('runs the operations of one key in the order they were asked for', async () => {
		const target = storage();
		const order: string[] = [];
		const { opened, open } = gate();

		const first = inStorageOrder(target, 'draft', async () => {
			await opened;
			order.push('save');
		});
		const second = inStorageOrder(target, 'draft', () => void order.push('remove'));
		open();
		await Promise.all([first, second]);

		expect(order).toEqual(['save', 'remove']);
	});

	test('queues an operation that an earlier operation starts itself, before that one ends', async () => {
		const target = storage();
		const order: string[] = [];
		const { opened, open } = gate();
		let nested: Promise<void> | undefined;

		const first = inStorageOrder(target, 'draft', async () => {
			nested = inStorageOrder(target, 'draft', () => void order.push('remove'));
			await opened;
			order.push('save');
		});
		open();
		await Promise.all([first, nested]);

		expect(order).toEqual(['save', 'remove']);
	});

	test('does not make another key or another storage wait, and goes on after a failed operation', async () => {
		const target = storage();
		const { opened, open } = gate();
		const order: string[] = [];

		const held = inStorageOrder(target, 'a', async () => {
			await opened;
			order.push('a');
		});
		await inStorageOrder(target, 'b', () => void order.push('b'));
		await inStorageOrder(storage(), 'a', () => void order.push('other storage'));
		open();
		await held;
		const failed = inStorageOrder(target, 'a', () => Promise.reject(new Error('disk full')));
		const after = inStorageOrder(target, 'a', () => 'next');

		await expect(failed).rejects.toThrow('disk full');
		await expect(after).resolves.toBe('next');
		expect(order).toEqual(['b', 'other storage', 'a']);
	});
});
