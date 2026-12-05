import { createBrowserActionRegistrations } from '@/browser/action-registrations';

function prefixed(this: { prefix: string }, formId: string): string {
	return `${this.prefix}${formId}`;
}

createBrowserActionRegistrations({ getStorageKey: (formId) => `forms:${formId}` });
createBrowserActionRegistrations({ getStorageKey: prefixed.bind({ prefix: 'forms:' }) });
// @ts-expect-error getStorageKey is called as a plain function, so a function that reads `this` is refused
createBrowserActionRegistrations({ getStorageKey: prefixed });
