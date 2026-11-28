import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createBrowserActionRegistrations } from '@/browser/action-registrations';
import { createGDPRConsent } from '@/browser/tools/gdpr-consent';
import { createLocalStorageAutoSaveStorage } from '@/browser/tools/auto-save-storage';
import { SubmitActionRegistration } from '@/actions/plugins/form-submit.registration';
import { createMockBuilderContext, createMockFetch, MockLocalStorage } from '../actions/__tools';

const SENTINEL = 'SENTINEL-VALUE';
const levels = ['info', 'warn', 'error'] as const;

describe('Scenario: Diagnostics never carry the values a package passes through', () => {
	let logged: unknown[][];
	let spies: ReturnType<typeof vi.spyOn>[];
	let originalFetch: typeof fetch;

	beforeEach(() => {
		logged = [];
		spies = levels.map((level) =>
			vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
				logged.push(args);
			}),
		);
		originalFetch = global.fetch;
	});

	afterEach(() => {
		for (const spy of spies) spy.mockRestore();
		global.fetch = originalFetch;
	});

	function expectNoSentinel(): void {
		for (const args of logged) expect(JSON.stringify(args)).not.toContain(SENTINEL);
	}

	test('an auto-save of a draft holding a value logs nothing with that value', async () => {
		const localStorage = new MockLocalStorage();
		const consent = createGDPRConsent(localStorage);
		const storage = createLocalStorageAutoSaveStorage(localStorage);
		const registrations = createBrowserActionRegistrations({ storage, consent });
		const context = createMockBuilderContext(
			{ id: 'save', $type: 'auto_save' as const, enabled: true },
			{ formData: { email: SENTINEL } },
		);

		consent.grantConsent();
		const result = await registrations.AutoSaveActionRegistration.execute(context);

		expect(result.success).toBe(true);
		expectNoSentinel();
	});

	test('a default submit that succeeds with a value logs the form id only', async () => {
		global.fetch = createMockFetch({ '/api/submit': { ok: true, data: { success: true } } });
		const context = createMockBuilderContext(
			{ id: 'submit', $type: 'submit' as const, enabled: true, endpoint: '/api/submit', method: 'POST' as const },
			{ formData: { email: SENTINEL } },
		);

		const result = await SubmitActionRegistration.execute(context);

		expect(result.success).toBe(true);
		expect(logged.length).toBeGreaterThan(0);
		expectNoSentinel();
	});
});
