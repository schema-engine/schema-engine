/** @jsxImportSource @ecopages/jsx */
import { createRoot, type JsxRoot } from '@ecopages/jsx/client';
import { createLog } from '@/lib/examples/live-save/log';
import { DraftForm, ProfileForm, SignupForm, showLog } from '@/lib/examples/live-save/live-save.radiant';
import { createMockServer } from '@/lib/examples/live-save/mock-server.helper';
import type { LiveSaveFormName } from './index';

/**
 * @remarks
 * Starts each form of the Live save example on its frame, on the first load and after each client-side navigation.
 * Every frame has a mock server and a log of its own, and the forms are the ones of the example's files: the actions
 * they run are dispatched by the form runtime, and the log shows what reached the server.
 *
 * The signup form's button removes the form from the page and renders it again, which is a `form_unmount` and a
 * new mount; the log stays, and so does the server.
 */
const DEMO_SELECTOR = '[data-live-save]';
const FORMS = { draft: DraftForm, profile: ProfileForm, signup: SignupForm } as const;
const started = new WeakSet<Element>();

function start(demo: HTMLElement): void {
	if (started.has(demo)) return;
	const stage = demo.querySelector<HTMLElement>('[data-stage]');
	const list = demo.querySelector<HTMLElement>('[data-log]');
	const form = FORMS[demo.dataset.liveSave as LiveSaveFormName];
	if (!stage || !list || !form) return;
	started.add(demo);

	const server = createMockServer();
	const log = createLog();
	showLog(list, log);
	const root: JsxRoot = createRoot(stage);
	let shown = true;
	root.render(form({ fetch: server.fetch, log }));

	const toggle = demo.querySelector<HTMLButtonElement>('[data-toggle-form]');
	toggle?.addEventListener('click', () => {
		if (shown) root.unmount();
		else root.render(form({ fetch: server.fetch, log }));
		shown = !shown;
		toggle.textContent = shown ? 'Remove the form' : 'Put the form back';
	});
}

function startDemos(): void {
	for (const demo of document.querySelectorAll<HTMLElement>(DEMO_SELECTOR)) start(demo);
}

startDemos();
document.addEventListener('eco:page-load', startDemos);
document.addEventListener('eco:after-swap', startDemos);
