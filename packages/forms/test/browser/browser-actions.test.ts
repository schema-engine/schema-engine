import { describe, expect, test } from 'vitest';
import { createBrowserActionRegistrations } from '@/browser/action-registrations';
import { createGDPRConsent } from '@/browser/tools/gdpr-consent';
import { createLocalStorageAutoSaveStorage } from '@/browser/tools/auto-save-storage';
import { autoSavePlugin, getAutoSaveDraftStorageKey, loadDraft } from '@/actions/plugins/auto-save.plugin';
import { createMockBuilderContext, MockLocalStorage } from '../actions/__tools';

describe('browser action registrations', () => {
	test('auto-save stores one shared draft key only with consent and revocation clears it', async () => {
		const localStorage = new MockLocalStorage();
		const consent = createGDPRConsent(localStorage);
		const storage = createLocalStorageAutoSaveStorage(localStorage);
		const registrations = createBrowserActionRegistrations({ storage, consent });
		const action = { id: 'save', $type: 'auto_save' as const, enabled: true };
		const context = createMockBuilderContext(action, { formData: { email: 'ada@example.com' } });
		const draftKey = getAutoSaveDraftStorageKey(context.formId);

		await registrations.AutoSaveActionRegistration.execute(context);
		expect(localStorage.getItem(draftKey)).toBeNull();

		consent.grantConsent();
		const saveResult = await registrations.AutoSaveActionRegistration.execute(context);
		expect(saveResult.success).toBe(true);
		expect(JSON.parse(localStorage.getItem(draftKey) ?? 'null')).toEqual({ email: 'ada@example.com' });

		consent.revokeConsent();
		expect(localStorage.getItem(draftKey)).toBeNull();
		expect(consent.hasConsent()).toBe(false);
	});

	test('consent revocation clears drafts saved at a custom key', async () => {
		const localStorage = new MockLocalStorage();
		const consent = createGDPRConsent(localStorage);
		const storage = createLocalStorageAutoSaveStorage(localStorage);
		const customDraftKey = 'customer-profile-draft';
		const registrations = createBrowserActionRegistrations({
			storage,
			consent,
			getStorageKey: () => customDraftKey,
		});
		const action = { id: 'save', $type: 'auto_save' as const, enabled: true };
		const context = createMockBuilderContext(action, { formData: { email: 'ada@example.com' } });

		consent.grantConsent();
		const saveResult = await registrations.AutoSaveActionRegistration.execute(context);
		expect(saveResult.success).toBe(true);
		expect(localStorage.getItem(customDraftKey)).not.toBeNull();

		consent.revokeConsent();
		expect(localStorage.getItem(customDraftKey)).toBeNull();
		expect(localStorage.length).toBe(0);
	});

	test('consent revocation clears the tracked drafts without scanning storage', () => {
		const entries = new Map<string, string>();
		const browserStorage = {
			getItem: (key: string) => entries.get(key) ?? null,
			setItem: (key: string, value: string) => void entries.set(key, value),
			removeItem: (key: string) => void entries.delete(key),
		};
		const consent = createGDPRConsent(browserStorage);

		consent.grantConsent();
		createLocalStorageAutoSaveStorage(browserStorage).save('autosave_contact', { email: 'ada@example.com' });
		expect(entries.has('autosave_contact')).toBe(true);

		consent.revokeConsent();
		expect(entries.size).toBe(0);
	});

	test('a revoke after the consent check of a save, before its write, leaves no draft', async () => {
		const localStorage = new MockLocalStorage();
		const consent = createGDPRConsent(localStorage);
		const storage = createLocalStorageAutoSaveStorage(localStorage);
		let checks = 0;
		const registrations = createBrowserActionRegistrations({
			storage,
			consent: { hasConsent: () => (checks++, consent.hasConsent()) },
		});
		const context = createMockBuilderContext(
			{ id: 'save', $type: 'auto_save' as const, enabled: true },
			{ formData: { email: 'ada@example.com' } },
		);
		const draftKey = getAutoSaveDraftStorageKey(context.formId);

		consent.grantConsent();
		const saving = registrations.AutoSaveActionRegistration.execute(context);
		expect(checks).toBe(1);
		consent.revokeConsent();
		await saving;

		expect(localStorage.getItem(draftKey)).toBeNull();
	});

	test('a revoke while an async consent check settles leaves no draft, even for a key not yet saved', async () => {
		const localStorage = new MockLocalStorage();
		const consent = createGDPRConsent(localStorage);
		const storage = createLocalStorageAutoSaveStorage(localStorage);
		let answer!: (granted: boolean) => void;
		const plugin = autoSavePlugin({
			storage,
			shouldSave: () => new Promise<boolean>((resolve) => (answer = resolve)),
		});
		const context = createMockBuilderContext(
			{ id: 'save', $type: 'auto_save' as const, enabled: true },
			{ formData: { email: 'ada@example.com' } },
		);
		const draftKey = getAutoSaveDraftStorageKey(context.formId);

		consent.grantConsent();
		const saving = plugin.execute(context);
		answer(true);
		consent.revokeConsent();
		const result = await saving;
		expect(result.success).toBe(true);

		expect(await loadDraft(storage, draftKey)).toBeNull();
		expect(localStorage.getItem(draftKey)).toBeNull();
		expect(localStorage.length).toBe(0);
	});

	test('reset removes the draft written by the auto-save registration', async () => {
		const localStorage = new MockLocalStorage();
		const consent = createGDPRConsent(localStorage);
		const storage = createLocalStorageAutoSaveStorage(localStorage);
		const registrations = createBrowserActionRegistrations({ storage, consent, confirm: () => true });
		const saveAction = { id: 'save', $type: 'auto_save' as const, enabled: true };
		const resetAction = { id: 'reset', $type: 'reset' as const, enabled: true };
		const context = createMockBuilderContext(saveAction, { formData: { email: 'ada@example.com' } });
		const draftKey = getAutoSaveDraftStorageKey(context.formId);

		consent.grantConsent();
		await registrations.AutoSaveActionRegistration.execute(context);
		expect(localStorage.getItem(draftKey)).not.toBeNull();

		const resetContext = createMockBuilderContext(resetAction, { formData: context.formData });
		const resetResult = await registrations.ResetActionRegistration.execute(resetContext);
		expect(resetResult.success).toBe(true);
		expect(localStorage.getItem(draftKey)).toBeNull();
	});

	test('reset removes the draft at the getStorageKey both registrations share, and leaves the default key unused', async () => {
		const localStorage = new MockLocalStorage();
		const consent = createGDPRConsent(localStorage);
		const storage = createLocalStorageAutoSaveStorage(localStorage);
		const getStorageKey = (formId: string) => `contact-draft:${formId}`;
		const registrations = createBrowserActionRegistrations({
			storage,
			consent,
			confirm: () => true,
			getStorageKey,
		});
		const saveAction = { id: 'save', $type: 'auto_save' as const, enabled: true };
		const resetAction = { id: 'reset', $type: 'reset' as const, enabled: true };
		const context = createMockBuilderContext(saveAction, { formData: { email: 'ada@example.com' } });
		const draftKey = getStorageKey(context.formId);

		consent.grantConsent();
		await registrations.AutoSaveActionRegistration.execute(context);
		expect(JSON.parse(localStorage.getItem(draftKey) ?? 'null')).toEqual({ email: 'ada@example.com' });
		expect(localStorage.getItem(getAutoSaveDraftStorageKey(context.formId))).toBeNull();

		const resetContext = createMockBuilderContext(resetAction, { formData: context.formData });
		const resetResult = await registrations.ResetActionRegistration.execute(resetContext);
		expect(resetResult.success).toBe(true);
		expect(localStorage.getItem(draftKey)).toBeNull();
	});

	test('getStorageKey is called as a plain function, with no receiver, by both actions', async () => {
		const localStorage = new MockLocalStorage();
		const consent = createGDPRConsent(localStorage);
		const storage = createLocalStorageAutoSaveStorage(localStorage);
		function getStorageKey(this: unknown, formId: string) {
			if (this !== undefined) throw new Error('getStorageKey was called with a receiver');
			return `plain:${formId}`;
		}
		const registrations = createBrowserActionRegistrations({
			storage,
			consent,
			confirm: () => true,
			getStorageKey,
		});
		const context = createMockBuilderContext(
			{ id: 'save', $type: 'auto_save' as const, enabled: true },
			{ formData: { email: 'ada@example.com' } },
		);
		const draftKey = `plain:${context.formId}`;

		consent.grantConsent();
		await registrations.AutoSaveActionRegistration.execute(context);
		expect(localStorage.getItem(draftKey)).not.toBeNull();

		const resetContext = createMockBuilderContext({ id: 'reset', $type: 'reset' as const, enabled: true });
		const resetResult = await registrations.ResetActionRegistration.execute(resetContext);
		expect(resetResult.success).toBe(true);
		expect(localStorage.getItem(draftKey)).toBeNull();
	});

	test('a getStorageKey that returns an empty string falls back to the default key in both actions', async () => {
		const localStorage = new MockLocalStorage();
		const consent = createGDPRConsent(localStorage);
		const storage = createLocalStorageAutoSaveStorage(localStorage);
		const registrations = createBrowserActionRegistrations({
			storage,
			consent,
			confirm: () => true,
			getStorageKey: () => '',
		});
		const context = createMockBuilderContext(
			{ id: 'save', $type: 'auto_save' as const, enabled: true },
			{ formData: { email: 'ada@example.com' } },
		);
		const draftKey = getAutoSaveDraftStorageKey(context.formId);

		consent.grantConsent();
		await registrations.AutoSaveActionRegistration.execute(context);
		expect(localStorage.getItem(draftKey)).not.toBeNull();
		expect(localStorage.getItem('')).toBeNull();

		const resetContext = createMockBuilderContext({ id: 'reset', $type: 'reset' as const, enabled: true });
		await registrations.ResetActionRegistration.execute(resetContext);
		expect(localStorage.getItem(draftKey)).toBeNull();
	});
});
