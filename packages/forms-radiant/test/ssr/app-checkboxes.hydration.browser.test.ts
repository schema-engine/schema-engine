import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, test } from 'vitest';
import { dirtyFields, loadServed, loads } from './served-page';

const tags = { module: '../support/app-checkbox-controls.tsx', engine: 'createAppCheckboxEngine' };

const printedValues = { one: 2, team: 3, channel: 2, topics: [3], volume: 4, news: false };

/** Every checkbox the application put in its markup, inside the controls and beside them. */
const appBoxes = (root: ParentNode) => [
	...root.querySelectorAll<HTMLInputElement>(
		'.app-inside input, input.app-inside, .app-beside-radiant input, input.app-beside',
	),
];

const checkedOf = (boxes: readonly HTMLInputElement[]) => boxes.map((box) => box.checked);

const APP_BOXES = 12;

const option = (root: ParentNode, name: string, value: string) =>
	root.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!;

const press = (root: ParentNode) => {
	for (const box of appBoxes(root)) box.click();
};

test.each(loads)(
	'an app checkbox pressed before the scripts load is no part of a value, $place with $order',
	async (load) => {
		const { root, snapshot } = await loadServed(inject('ssrAppCheckboxHtml'), load, tags, press);

		expect(snapshot().values).toEqual(printedValues);
		expect(dirtyFields(snapshot().dirty)).toEqual([]);
		expect(checkedOf(appBoxes(root))).toEqual(Array(APP_BOXES).fill(true));
		expect(option(root, 'channel', '2').checked).toBe(true);
		expect(option(root, 'topics', '3').checked).toBe(true);
		expect(option(root, 'topics', '1').checked).toBe(false);
	},
);

test.each(loads)('a pick beside pressed app checkboxes is kept, $place with $order', async (load) => {
	const { root, snapshot } = await loadServed(inject('ssrAppCheckboxHtml'), load, tags, (served) => {
		press(served);
		option(served, 'channel', '3').click();
		option(served, 'topics', '2').click();
	});

	expect(snapshot().values).toEqual({ ...printedValues, channel: 3, topics: [2, 3] });
	expect(dirtyFields(snapshot().dirty)).toEqual(['channel', 'topics']);
	expect(checkedOf(appBoxes(root))).toEqual(Array(APP_BOXES).fill(true));
});

test.each(loads)(
	'a read-only field leaves an app checkbox pressed before the scripts load as it is, $place with $order',
	async (load) => {
		const { root, snapshot } = await loadServed(inject('ssrReadOnlyAppCheckboxHtml'), load, tags, (served) => {
			press(served);
			option(served, 'channel', '3').click();
			option(served, 'topics', '2').click();
		});

		expect(snapshot().values).toEqual(printedValues);
		expect(checkedOf(appBoxes(root))).toEqual(Array(APP_BOXES).fill(true));
		expect(option(root, 'channel', '2').checked).toBe(true);
		expect(option(root, 'topics', '2').checked).toBe(false);
	},
);

test.each(loads)('a read-only field takes a press on an app checkbox, $place with $order', async (load) => {
	const { root, snapshot } = await loadServed(inject('ssrReadOnlyAppCheckboxHtml'), load, tags);

	press(root);
	option(root, 'channel', '3').click();
	option(root, 'topics', '2').click();

	expect(checkedOf(appBoxes(root))).toEqual(Array(APP_BOXES).fill(true));
	expect(option(root, 'channel', '2').checked).toBe(true);
	expect(option(root, 'topics', '2').checked).toBe(false);
	expect(snapshot().values).toEqual(printedValues);
	for (const box of appBoxes(root)) expect(box.hasAttribute('aria-readonly')).toBe(false);
	expect(option(root, 'topics', '3').getAttribute('aria-readonly')).toBe('true');
});

test.each(loads)('an app checkbox is no value event and is not marked invalid, $place with $order', async (load) => {
	const { root, container, snapshot } = await loadServed(inject('ssrAppCheckboxHtml'), load, tags);
	const announced: string[] = [];
	for (const host of root.querySelectorAll('app-radio, app-checks')) {
		for (const type of ['input', 'change']) {
			host.addEventListener(type, (event) => {
				if (event.target === host) announced.push(`${host.localName} ${type}`);
			});
		}
	}

	press(root);

	expect(announced).toEqual([]);
	expect(dirtyFields(snapshot().dirty)).toEqual([]);

	container.setValue('topics', []);
	await container.validate();

	await expect.poll(() => option(root, 'topics', '1').getAttribute('aria-invalid')).toBe('true');
	for (const box of appBoxes(root)) expect(box.hasAttribute('aria-invalid')).toBe(false);
});
