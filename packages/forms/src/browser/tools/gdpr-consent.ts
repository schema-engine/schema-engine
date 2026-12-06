import { loggableError, logger } from '../../lib/logger.js';
import { clearTrackedAutoSaveDrafts } from './auto-save-storage.js';

const consentKey = 'gdpr_consent_form_autosave';
const consentVersion = '1.0';

export interface BrowserStorage {
	getItem: (key: string) => string | null;
	removeItem: (key: string) => void;
	setItem: (key: string, value: string) => void;
}

export interface GDPRConsentStatus {
	granted: boolean;
	version: string;
	timestamp: string;
}

export interface GDPRConsentTool {
	isLocalStorageAvailable: () => boolean;
	getConsent: () => GDPRConsentStatus | null;
	hasConsent: () => boolean;
	grantConsent: () => void;
	revokeConsent: () => void;
	needsConsentUpdate: () => boolean;
}

function browserLocalStorage(): BrowserStorage | undefined {
	try {
		return typeof window === 'undefined' ? undefined : window.localStorage;
	} catch {
		return undefined;
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isConsentStatus(value: unknown): value is GDPRConsentStatus {
	return (
		isRecord(value) &&
		typeof value.granted === 'boolean' &&
		typeof value.version === 'string' &&
		typeof value.timestamp === 'string'
	);
}

/**
 * Creates a consent store backed by browser storage.
 *
 * @remarks Supplying a storage adapter keeps consent behavior testable without
 * a browser and lets hosts provide an isolated storage instance. Revoking consent
 * also removes the drafts the auto-save adapters over the same storage wrote,
 * after any save of theirs still writing.
 */
export function createGDPRConsent(storage: BrowserStorage | undefined = browserLocalStorage()): GDPRConsentTool {
	const isLocalStorageAvailable = (): boolean => {
		if (!storage) return false;

		try {
			const testKey = '__schema_engine_storage_test__';
			storage.setItem(testKey, 'test');
			storage.removeItem(testKey);
			return true;
		} catch {
			return false;
		}
	};

	const getConsent = (): GDPRConsentStatus | null => {
		if (!storage) return null;

		try {
			const value = storage.getItem(consentKey);
			if (!value) return null;

			const parsed: unknown = JSON.parse(value);
			return isConsentStatus(parsed) ? parsed : null;
		} catch {
			return null;
		}
	};

	const hasConsent = (): boolean => {
		const consent = getConsent();
		return consent?.granted === true && consent.version === consentVersion;
	};

	const grantConsent = (): void => {
		if (!isLocalStorageAvailable()) {
			logger.warn('Cannot store consent because browser storage is unavailable');
			return;
		}

		try {
			storage?.setItem(
				consentKey,
				JSON.stringify({ granted: true, version: consentVersion, timestamp: new Date().toISOString() }),
			);
		} catch (error) {
			logger.error('Failed to store consent', { error: loggableError(error) });
		}
	};

	const revokeConsent = (): void => {
		if (!storage) return;

		try {
			storage.removeItem(consentKey);
			clearTrackedAutoSaveDrafts(storage);
		} catch (error) {
			logger.error('Failed to revoke consent', { error: loggableError(error) });
		}
	};

	const needsConsentUpdate = (): boolean => getConsent()?.version !== consentVersion;

	return {
		isLocalStorageAvailable,
		getConsent,
		hasConsent,
		grantConsent,
		revokeConsent,
		needsConsentUpdate,
	};
}

/** Consent store backed by the browser's `localStorage`. */
export const GDPRConsent: GDPRConsentTool = createGDPRConsent();
