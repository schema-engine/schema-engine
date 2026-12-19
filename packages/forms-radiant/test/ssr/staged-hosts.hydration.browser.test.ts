import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, test } from 'vitest';
import { loadServed, stagedLoads } from './served-page';

const applications = {
	'the application tags': {
		tags: { module: '../support/acme-controls.tsx', engine: 'createAcmeEngine' },
		editable: 'ssrStagedHtml',
		readOnly: 'ssrReadOnlyStagedHtml',
		loads: stagedLoads,
	},
	'the built-in hosts': {
		tags: { module: '../support/built-in-controls.ts', engine: 'createBuiltInEngine' },
		editable: 'ssrStagedBuiltInHtml',
		readOnly: 'ssrReadOnlyStagedBuiltInHtml',
		/** The package defines the built-in hosts, so a visit after it finds them defined. */
		loads: stagedLoads.filter((load) => load.order !== 'the tags last'),
	},
} as const;

const cases = Object.entries(applications).flatMap(([application, served]) =>
	served.loads.map((load) => ({ application, ...served, ...load })),
);

/** What the server printed of each field that has a value. */
const printed = { one: 2, many: [3, 1], team: 3, channel: 2, topics: [2, 1], volume: 4, count: 5 };

const host = (root: ParentNode, name: string) => root.querySelector<HTMLElement>(`[name="${name}"][data-rui-control]`)!;
const part = (root: ParentNode, name: string, selector: string) =>
	host(root, name).querySelector<HTMLElement>(selector)!;

/** A visitor changes every control, once Radiant UI's own elements answer them. */
function pick(root: ParentNode): void {
	for (const [name, value] of [
		['one', '3'],
		['many', '2'],
	]) {
		part(root, name!, '[data-select-trigger]').click();
		part(root, name!, `[role="option"][data-value="${value}"]`).click();
	}
	part(root, 'team', '[data-combobox-trigger]').click();
	part(root, 'team', '[role="option"][data-value="1"]').click();
	part(root, 'channel', 'input[value="3"]').click();
	part(root, 'topics', 'input[value="3"]').click();
	const thumb = part(root, 'volume', '[data-thumb]');
	thumb.focus();
	thumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true }));
	part(root, 'count', '[data-number-field-action="increment"]').click();
	part(root, 'blank', '[data-select-trigger]').click();
	part(root, 'blank', '[role="option"][data-value="1"]').click();
	const unset = part(root, 'unset', '[data-thumb]');
	unset.focus();
	unset.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, composed: true }));
}

/** What each control shows the visitor. */
const shown = (root: ParentNode) => ({
	one: part(root, 'one', '[data-select-value]').textContent,
	team: (part(root, 'team', '[data-combobox-input]') as HTMLInputElement).value,
	channel: (part(root, 'channel', 'input:checked') as HTMLInputElement).value,
	topics: [...host(root, 'topics').querySelectorAll<HTMLInputElement>('input:checked')].map((input) => input.value),
	volume: part(root, 'volume', '[data-thumb]').getAttribute('aria-valuenow'),
	count: (part(root, 'count', 'input') as HTMLInputElement).value,
	blank: part(root, 'blank', '[data-select-value]').textContent,
	unset: part(root, 'unset', '[data-thumb]').getAttribute('aria-valuenow'),
});

test.each(cases)(
	'a change made on an upgraded control is kept when $application arrive, $place with $order',
	async ({ editable, tags, ...load }) => {
		const { root, snapshot } = await loadServed(inject(editable), load, tags, undefined, pick);

		expect(snapshot().values).toEqual({
			...printed,
			one: 3,
			many: [3, 1, 2],
			team: 1,
			channel: 3,
			topics: [1, 2, 3],
			volume: 5,
			count: 6,
			blank: 1,
			unset: 9,
		});
		expect(Object.keys(snapshot().dirty).map((path) => path.split('.')[0])).toEqual(
			expect.arrayContaining(['one', 'many', 'team', 'channel', 'topics', 'volume', 'count', 'blank', 'unset']),
		);
		expect(shown(root)).toEqual({
			one: 'Three',
			team: 'One',
			channel: '3',
			topics: ['1', '2', '3'],
			volume: '5',
			count: '6',
			blank: 'One',
			unset: '9',
		});
	},
);

test.each(cases)(
	'upgraded controls the visitor left alone are no change when $application arrive, $place with $order',
	async ({ editable, tags, ...load }) => {
		const { snapshot } = await loadServed(inject(editable), load, tags);

		expect(snapshot().values).toEqual(printed);
		expect(snapshot().dirty).toEqual({});
	},
);

test.each(cases)(
	'a read-only field undoes a change made on an upgraded control when $application arrive, $place with $order',
	async ({ readOnly, tags, ...load }) => {
		const { root, snapshot } = await loadServed(inject(readOnly), load, tags, undefined, pick);

		expect(snapshot().values).toEqual(printed);
		expect(snapshot().dirty).toEqual({});
		expect(shown(root)).toEqual({
			one: 'Two',
			team: 'Three',
			channel: '2',
			topics: ['1', '2'],
			volume: '4',
			count: '5',
			blank: '',
			unset: '10',
		});
	},
);

/** Picks in the combobox, then types a new search into it, which opens its list. */
function search(root: ParentNode): void {
	part(root, 'team', '[data-combobox-trigger]').click();
	part(root, 'team', '[role="option"][data-value="1"]').click();
	const input = part(root, 'team', '[data-combobox-input]') as HTMLInputElement;
	input.value = 'T';
	input.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'T', inputType: 'insertText' }));
}

test.each(cases)(
	'a list the visitor has open stays open when $application arrive, $place with $order',
	async ({ editable, tags, ...load }) => {
		const { root, snapshot } = await loadServed(inject(editable), load, tags, undefined, search);

		expect(snapshot().values).toMatchObject({ team: 1 });
		expect(part(root, 'team', '[data-combobox-input]').getAttribute('aria-expanded')).toBe('true');
	},
);
