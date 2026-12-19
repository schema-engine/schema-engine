import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import type { FormStateContainer } from '@schema-engine/forms/state-container';
import { germanMessages } from './messages-fixture';

const settled = () => new Promise((resolve) => setTimeout(resolve, 500));

const inputs = (root: ParentNode, name: string) => [
	...root.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`),
];

const choices = (root: ParentNode) => ({
	channel: inputs(root, 'channel').map((input) => input.checked),
	topics: inputs(root, 'topics').map((input) => input.checked),
});

const printedValues = { one: 2, many: [3, 1], team: 3, channel: 2, topics: [1, 2], volume: 4 };
const printed = { channel: [false, true, false], topics: [true, true, false] };
const pickedValues = { ...printedValues, channel: 3, topics: [2, 3] };
const picked = { channel: [false, false, true], topics: [false, true, true] };

/** What a visitor can do to the markup while no script runs. */
function press(root: ParentNode): void {
	inputs(root, 'channel')[2]!.click();
	inputs(root, 'topics')[0]!.click();
	inputs(root, 'topics')[2]!.click();
	for (const pin of root.querySelectorAll<HTMLInputElement>('.acme-pin')) pin.click();
}

const orders = ['the package first', 'the controls first', 'the tags last'];
const places = ['in the document', 'in a shadow root'];
const loads = places.flatMap((place) => orders.map((order) => ({ place, order })));

/** A module of this folder, or one beside it, as the frame's script imports it. */
const url = (file: string) => JSON.stringify(new URL(/* @vite-ignore */ file, import.meta.url).href);

/** The server's markup in a frame, where the scripts load once `act` has run. */
async function loadServed(
	html: string,
	{ place, order }: (typeof loads)[number],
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
	const importControls = order === 'the controls first' ? `await import(${url('./early-choices-controls.ts')});` : '';
	const visit = `await new Promise((resolve) => setTimeout(resolve, 300));
		window.between();`;
	script.textContent = `(async () => {
		${importControls}
		const { assignEngine } = await import(${url('./control-field-early-page.ts')});
		${order === 'the tags last' ? visit : ''}
		const { createAcmeEngine } = await import(${url('../support/acme-controls.tsx')});
		${order === 'the tags last' ? '' : visit}
		window.container = assignEngine(window.app, createAcmeEngine());
	})().catch((error) => { window.failed = String(error); });`;
	page.document.body.append(script);
	await expect.poll(() => page.container?.() ?? page.failed, { timeout: 10_000 }).toBeTruthy();
	await settled();
	expect(page.failed).toBeUndefined();
	expect(errors).toEqual([]);
	const container = page.container!()!;
	return { root, container, snapshot: () => container.getSnapshot() };
}

const dirtyFields = (dirty: object) => [...new Set(Object.keys(dirty).map((path) => path.split('.')[0]))].toSorted();

test.each(loads)('a choice made before the scripts load is kept, $place with $order', async (load) => {
	const { root, snapshot } = await loadServed(inject('ssrControlFieldHtml'), load, press);

	expect(snapshot().values).toEqual(pickedValues);
	expect(choices(root)).toEqual(picked);
	expect(dirtyFields(snapshot().dirty)).toEqual(['channel', 'topics']);
});

test.each(loads)('a choice made while the scripts load is kept, $place with $order', async (load) => {
	const { root, snapshot } = await loadServed(inject('ssrControlFieldHtml'), load, undefined, press);

	expect(snapshot().values).toEqual(pickedValues);
	expect(choices(root)).toEqual(picked);
	expect(dirtyFields(snapshot().dirty)).toEqual(['channel', 'topics']);
});

test.each(loads)('tags the visitor left alone hold what the server printed, $place with $order', async (load) => {
	const { root, snapshot } = await loadServed(inject('ssrControlFieldHtml'), load);

	expect(snapshot().values).toEqual(printedValues);
	expect(choices(root)).toEqual(printed);
	expect(dirtyFields(snapshot().dirty)).toEqual([]);
});

test.each(loads)(
	'a read-only tag pressed before the scripts load keeps what the server printed, $place with $order',
	async (load) => {
		const { root, snapshot } = await loadServed(inject('ssrReadOnlyControlFieldHtml'), load, press);

		expect(snapshot().values).toEqual(printedValues);
		expect(choices(root)).toEqual(printed);
		expect(dirtyFields(snapshot().dirty)).toEqual([]);
		expect(root.querySelector('.acme-select [data-select-value]')!.textContent).toBe('Two');
		expect(root.querySelector<HTMLInputElement>('[data-combobox-input]')!.readOnly).toBe(true);
	},
);

const disabledInputs = (root: ParentNode) =>
	['channel', 'topics'].flatMap((name) => inputs(root, name).map((input) => input.disabled));

test.each(loads)('a tag a constraint disables stays disabled until it lifts, $place with $order', async (load) => {
	const { root, container, snapshot } = await loadServed(inject('ssrLockedControlFieldHtml'), load, (served) => {
		expect(disabledInputs(served)).toEqual(Array(6).fill(true));
		press(served);
	});

	expect(snapshot().values).toMatchObject(printedValues);
	expect(choices(root)).toEqual(printed);
	expect(disabledInputs(root)).toEqual(Array(6).fill(true));

	container.setValue('mode', 'open');

	await expect.poll(() => disabledInputs(root)).toEqual(Array(6).fill(false));
	press(root);
	await expect.poll(() => snapshot().values).toMatchObject(pickedValues);
});

const names = (root: ParentNode) =>
	[
		'.acme-select [data-tag-remove]',
		'.acme-select [data-select-toggle]',
		'.acme-select [role="listbox"]',
		'.acme-combobox [data-combobox-trigger]',
		'.acme-combobox [role="listbox"]',
	].map((selector) => root.querySelector(selector)?.getAttribute('aria-label'));

test.each(loads)('the parts a tag names keep the messages the server printed, $place with $order', async (load) => {
	let server: ReturnType<typeof names> = [];
	const { root } = await loadServed(inject('ssrGermanControlFieldHtml'), load, (served) => {
		server = names(served);
	});

	expect(server.slice(1)).toEqual([
		germanMessages.showOptions,
		expect.anything(),
		germanMessages.showSuggestions,
		expect.anything(),
	]);
	expect(names(root)).toEqual([
		germanMessages.removeOption.replace('{label}', 'Three'),
		germanMessages.showOptions,
		germanMessages.options,
		germanMessages.showSuggestions,
		germanMessages.suggestions,
	]);
});
