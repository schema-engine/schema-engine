import type { AutoSaveStorage } from './auto-save.plugin.js';

const tails = new WeakMap<AutoSaveStorage, Map<string, Promise<void>>>();

/**
 * Runs a storage operation on `key` once every operation started earlier on that key of `storage` has settled.
 *
 * @remarks
 * The one rule behind a draft that stays removed: a storage may ignore the `AbortSignal` of a save, so a save still
 * writing when the reset removes the draft would write it back afterwards. An operation of another key, or of another storage,
 * does not wait, and a failed operation does not hold back the next. With nothing earlier to wait for, the operation starts at once.
 * The operation takes its place before it is invoked, so one it starts itself on the same key (a consent check that unmounts another
 * form, whose reset removes the draft) queues behind it and does not overtake it.
 */
export function inStorageOrder<T>(storage: AutoSaveStorage, key: string, operation: () => Promise<T> | T): Promise<T> {
	let keys = tails.get(storage);
	if (!keys) {
		keys = new Map();
		tails.set(storage, keys);
	}
	const earlier = keys.get(key);
	let release!: () => void;
	const slot = new Promise<void>((resolve) => {
		release = resolve;
	});
	keys.set(key, slot);
	void slot.then(() => {
		if (keys.get(key) === slot) keys.delete(key);
	});
	const run = (async () => {
		if (earlier) await earlier;
		return operation();
	})();
	void run.then(release, release);
	return run;
}

/** Keys of `storage` with an operation still running or waiting in its order. */
export function pendingStorageKeys(storage: AutoSaveStorage): string[] {
	return [...(tails.get(storage)?.keys() ?? [])];
}
