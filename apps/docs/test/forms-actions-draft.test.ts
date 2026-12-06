import { afterEach, describe, expect, test, vi } from 'vitest';
import * as actionsPackage from '@schema-engine/actions';
import * as registryPackage from '@schema-engine/registry';
import * as formsPackage from '@schema-engine/forms';
import * as browserPackage from '@schema-engine/forms/browser';
import * as radiantPackage from '@schema-engine/forms-radiant';
import * as z from 'zod/mini';
import { titledRunner } from './snippet-harness';

const packages = {
	'@schema-engine/actions': actionsPackage,
	'@schema-engine/registry': registryPackage,
	'@schema-engine/forms': formsPackage,
	'@schema-engine/forms/browser': browserPackage,
	'@schema-engine/forms-radiant': radiantPackage,
	'zod/mini': z,
};

const pages = ['forms/getting-started', 'forms/actions'];

describe('forms/actions: the contact form with auto_save and reset', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	test('a successful submit clears the draft the form saved, and the reset does not write it back', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				async () =>
					new Response(JSON.stringify({ ok: true }), {
						status: 200,
						headers: { 'content-type': 'application/json' },
					}),
			),
		);
		const runner = titledRunner(pages, packages);
		const { contact } = runner.load('contact-actions.ts') as { contact: formsPackage.NormalizedFormConfig };
		const { engine: base } = runner.load('engine.ts') as { engine: formsPackage.FormEngine };
		const drafts = new Map<string, unknown>();
		const { AutoSaveActionRegistration, ResetActionRegistration } = browserPackage.createBrowserActionRegistrations(
			{
				storage: {
					save: (key, data) => void drafts.set(key, data),
					load: (key) => drafts.get(key) ?? null,
					remove: (key) => void drafts.delete(key),
				},
				consent: { hasConsent: () => true },
			},
		);
		const engine = base.extend({
			actions: [
				formsPackage.SubmitActionRegistration,
				formsPackage.NotificationActionRegistration,
				AutoSaveActionRegistration,
				browserPackage.GTMActionRegistration,
				ResetActionRegistration,
			],
		});
		const runtime = formsPackage.createFormRuntime({ engine, config: contact, host: { focus: () => {} } });
		const unmount = runtime.mount();

		runtime.container.setValue('subject', 'Hello');
		await vi.waitFor(() => expect(drafts.size).toBe(1), { timeout: 3000 });

		expect(await runtime.submit()).toBe('submitted');
		await new Promise((resolve) => setTimeout(resolve, 100));

		expect(runtime.container.getSnapshot().values.subject).toBeUndefined();
		expect([...drafts.keys()]).toEqual([]);
		unmount();
	});
});
