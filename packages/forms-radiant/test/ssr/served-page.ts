/**
 * A server-rendered page of tags of an application's own, in a frame whose scripts load once a visitor has acted on the
 * markup, in the orders and places an application can load it in.
 */
import { expect, onTestFinished } from 'vitest';
import type { FormStateContainer } from '@schema-engine/forms/state-container';

const settled = () => new Promise((resolve) => setTimeout(resolve, 500));

const orders = ['the package first', 'the controls first', 'the tags last'];
const places = ['in the document', 'in a shadow root'];

/** Every order the modules can run in, in the document and in a shadow root. */
export const loads = places.flatMap((place) => orders.map((order) => ({ place, order })));

/** The orders in which a visitor meets Radiant UI's controls before the hosts around them are defined. */
export const stagedLoads = places.flatMap((place) =>
	['a visit between the controls and the package', 'the tags last'].map((order) => ({ place, order })),
);

/** The module that defines an application's tags, from this folder, and the export of it that creates their engine. */
export interface ServedTags {
	readonly module: string;
	readonly engine: string;
}

/** A module of this folder, or one beside it, as the frame's script imports it. */
const url = (file: string) => JSON.stringify(new URL(/* @vite-ignore */ file, import.meta.url).href);

/** The server's markup in a frame, where the scripts load once `act` has run, and `between` before the engine. */
export async function loadServed(
	html: string,
	{ place, order }: (typeof loads)[number],
	tags: ServedTags,
	act: (root: ParentNode) => void = () => {},
	between: (root: ParentNode) => void = () => {},
) {
	const frame = document.createElement('iframe');
	frame.srcdoc = `<!doctype html><html><body><div id="app">${html}</div></body></html>`;
	const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
	document.body.append(frame);
	onTestFinished(() => frame.remove());
	await loaded;
	const page = frame.contentWindow as Window &
		typeof globalThis & {
			app?: ParentNode;
			between?: () => void;
			container?: () => FormStateContainer | undefined;
			failed?: string;
		};
	const errors: string[] = [];
	page.addEventListener('error', (event) => errors.push(event.message));
	let root: ParentNode = page.document.querySelector('#app')!;
	if (place === 'in a shadow root') {
		const host = page.document.querySelector('#app')!;
		const shadow = host.attachShadow({ mode: 'open' });
		shadow.append(...host.childNodes);
		root = shadow;
	}
	page.app = root;
	page.between = () => between(root);
	act(root);

	const script = page.document.createElement('script');
	script.type = 'module';
	const earlyVisit = order === 'a visit between the controls and the package';
	const importControls =
		order === 'the controls first' || earlyVisit ? `await import(${url('./early-choices-controls.ts')});` : '';
	const visit = `await new Promise((resolve) => setTimeout(resolve, 300));
		window.between();`;
	script.textContent = `(async () => {
		${importControls}
		${earlyVisit ? visit : ''}
		const { assignEngine } = await import(${url('./control-field-early-page.ts')});
		${order === 'the tags last' ? visit : ''}
		const tags = await import(${url(tags.module)});
		${order === 'the tags last' || earlyVisit ? '' : visit}
		window.container = assignEngine(window.app, tags.${tags.engine}());
	})().catch((error) => { window.failed = String(error); });`;
	page.document.body.append(script);
	await expect.poll(() => page.container?.() ?? page.failed, { timeout: 10_000 }).toBeTruthy();
	await settled();
	expect(page.failed).toBeUndefined();
	expect(errors).toEqual([]);
	const container = page.container!()!;
	return { root, container, snapshot: () => container.getSnapshot() };
}

/** The fields with a value of the user's, a list's items counted as their field. */
export const dirtyFields = (dirty: object) =>
	[...new Set(Object.keys(dirty).map((path) => path.split('.')[0]))].toSorted();
