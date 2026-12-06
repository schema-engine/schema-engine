import type { AutoSaveStorage } from '../../actions/plugins/auto-save.plugin.js';
import { inStorageOrder, pendingStorageKeys } from '../../actions/plugins/storage-order.js';
import { loggableError, logger } from '../../lib/logger.js';
import type { BrowserStorage } from './gdpr-consent.js';

const trackedDraftKeysStorageKey = '__schema_engine_auto_save_draft_keys__';

function browserLocalStorage(): BrowserStorage {
	if (typeof window === 'undefined') {
		throw new Error('Browser localStorage is unavailable');
	}

	return window.localStorage;
}

function readTrackedDraftKeys(storage: BrowserStorage): Set<string> {
	try {
		const value: unknown = JSON.parse(storage.getItem(trackedDraftKeysStorageKey) ?? 'null');
		return new Set(Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string') : []);
	} catch {
		return new Set();
	}
}

function writeTrackedDraftKeys(storage: BrowserStorage, keys: Set<string>): void {
	if (keys.size === 0) {
		storage.removeItem(trackedDraftKeysStorageKey);
		return;
	}

	storage.setItem(trackedDraftKeysStorageKey, JSON.stringify([...keys]));
}

/** The adapters `createLocalStorageAutoSaveStorage` built over each Web Storage. */
const adaptersByStorage = new WeakMap<BrowserStorage, Set<AutoSaveStorage>>();

function windowLocalStorage(): BrowserStorage | undefined {
	try {
		return typeof window === 'undefined' ? undefined : window.localStorage;
	} catch {
		return undefined;
	}
}

function adaptersOver(storage: BrowserStorage): AutoSaveStorage[] {
	const adapters = [...(adaptersByStorage.get(storage) ?? [])];
	return storage === windowLocalStorage() ? [...adapters, localStorageAutoSaveStorage] : adapters;
}

/**
 * Removes all tracked draft keys and their storage metadata.
 *
 * @remarks
 * The tracked drafts go at once. A save already running in the order of an adapter over `storage` may still write after
 * that, such as one whose `shouldSave` answered with a promise, so each key with an operation pending in an adapter's
 * order is removed again once that operation settled, including a key that save writes for the first time.
 */
export function clearTrackedAutoSaveDrafts(storage: BrowserStorage): void {
	for (const key of readTrackedDraftKeys(storage)) {
		storage.removeItem(key);
	}

	writeTrackedDraftKeys(storage, new Set());

	for (const adapter of adaptersOver(storage)) {
		for (const key of pendingStorageKeys(adapter)) {
			inStorageOrder(adapter, key, () => removeTrackedAutoSaveDraftKey(storage, key)).catch((error: unknown) => {
				logger.error('Failed to clear a form draft after consent was revoked', { error: loggableError(error) });
			});
		}
	}
}

/** Removes a draft key and stops tracking it for consent revocation. */
export function removeTrackedAutoSaveDraftKey(storage: BrowserStorage, key: string): void {
	storage.removeItem(key);
	const keys = readTrackedDraftKeys(storage);
	keys.delete(key);
	writeTrackedDraftKeys(storage, keys);
}

function trackAutoSaveDraftKey(storage: BrowserStorage, key: string): void {
	if (key === trackedDraftKeysStorageKey) return;

	const keys = readTrackedDraftKeys(storage);
	keys.add(key);
	writeTrackedDraftKeys(storage, keys);
}

function createAutoSaveStorage(resolveStorage: () => BrowserStorage) {
	return {
		save: (key: string, data: unknown): void => {
			const storage = resolveStorage();
			trackAutoSaveDraftKey(storage, key);
			storage.setItem(key, JSON.stringify(data));
		},
		load: (key: string): unknown => {
			const stored = resolveStorage().getItem(key);
			return stored === null ? null : JSON.parse(stored);
		},
		remove: (key: string): void => removeTrackedAutoSaveDraftKey(resolveStorage(), key),
	} satisfies AutoSaveStorage;
}

/**
 * Adapts a Web Storage implementation to the engine's auto-save storage port.
 *
 * @remarks
 * Revoking consent over the same Web Storage removes the drafts in this adapter's order, so pass this one adapter to
 * every action and `loadDraft` call of that storage.
 */
export function createLocalStorageAutoSaveStorage(storage: BrowserStorage) {
	const adapter = createAutoSaveStorage(() => storage);
	const adapters = adaptersByStorage.get(storage) ?? new Set();
	adaptersByStorage.set(storage, adapters.add(adapter));
	return adapter;
}

/** Browser localStorage adapter used by browser action registrations. */
export const localStorageAutoSaveStorage: AutoSaveStorage = createAutoSaveStorage(browserLocalStorage);
