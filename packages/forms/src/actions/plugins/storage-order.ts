import type { AutoSaveStorage } from './auto-save.plugin.js';

const tails = new WeakMap<AutoSaveStorage, Map<string, Promise<void>>>();

/**
 * Runs a storage operation on `key` once every operation started earlier on that key of `storage` has settled.
 *
 * @remarks
 * The one rule behind a draft that stays removed: a storage may ignore the `AbortSignal` of a save, so a save still
 * writing when the reset removes the draft would write it back afterwards. An operation of another key, or of another storage,
 * does not wait, and a failed operation does not hold back the next. With nothing earlier to wait for, the operation starts at once.
 */
export function inStorageOrder<T>(storage: AutoSaveStorage, key: string, operation: () => Promise<T> | T): Promise<T> {
	let keys = tails.get(storage);
	if (!keys) {
		keys = new Map();
		tails.set(storage, keys);
	}
	const earlier = keys.get(key);
	const run = earlier ? earlier.then(operation) : (async () => operation())();
	const settled = run.then(
		() => undefined,
		() => undefined,
	);
	keys.set(key, settled);
	void settled.then(() => {
		if (keys.get(key) === settled) keys.delete(key);
	});
	return run;
}
