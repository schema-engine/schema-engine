import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, test } from 'vitest';
import { germanMessages } from './messages-fixture';
import { dirtyFields, loadServed, loads } from './served-page';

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

const acme = { module: '../support/acme-controls.tsx', engine: 'createAcmeEngine' };

test.each(loads)('a choice made before the scripts load is kept, $place with $order', async (load) => {
	const { root, snapshot } = await loadServed(inject('ssrControlFieldHtml'), load, acme, press);

	expect(snapshot().values).toEqual(pickedValues);
	expect(choices(root)).toEqual(picked);
	expect(dirtyFields(snapshot().dirty)).toEqual(['channel', 'topics']);
});

test.each(loads)('a choice made while the scripts load is kept, $place with $order', async (load) => {
	const { root, snapshot } = await loadServed(inject('ssrControlFieldHtml'), load, acme, undefined, press);

	expect(snapshot().values).toEqual(pickedValues);
	expect(choices(root)).toEqual(picked);
	expect(dirtyFields(snapshot().dirty)).toEqual(['channel', 'topics']);
});

test.each(loads)('tags the visitor left alone hold what the server printed, $place with $order', async (load) => {
	const { root, snapshot } = await loadServed(inject('ssrControlFieldHtml'), load, acme);

	expect(snapshot().values).toEqual(printedValues);
	expect(choices(root)).toEqual(printed);
	expect(dirtyFields(snapshot().dirty)).toEqual([]);
});

test.each(loads)(
	'a read-only tag pressed before the scripts load keeps what the server printed, $place with $order',
	async (load) => {
		const { root, snapshot } = await loadServed(inject('ssrReadOnlyControlFieldHtml'), load, acme, press);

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
	const { root, container, snapshot } = await loadServed(
		inject('ssrLockedControlFieldHtml'),
		load,
		acme,
		(served) => {
			expect(disabledInputs(served)).toEqual(Array(6).fill(true));
			press(served);
		},
	);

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
	const { root } = await loadServed(inject('ssrGermanControlFieldHtml'), load, acme, (served) => {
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
