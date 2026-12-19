import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import type { FormStateContainer } from '@schema-engine/forms/state-container';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

type Snapshot = ReturnType<FormStateContainer['getSnapshot']>;

const settled = () => new Promise((resolve) => setTimeout(resolve, 500));

const inputs = (root: ParentNode, name: string) => [
	...root.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`),
];

/** What each native choice of the fixture holds. */
const choices = (root: ParentNode) =>
	Object.fromEntries(
		['unchecked', 'checkbox', 'switch', 'group', 'radio', 'unpicked', 'own-radio', 'own-group', 'own-checkbox'].map(
			(name) => [name, inputs(root, name).map((input) => input.checked)],
		),
	);

const fileNames = (root: ParentNode) => [...inputs(root, 'files')[0]!.files!].map((file) => file.name);

const printed = {
	unchecked: [false],
	checkbox: [true],
	switch: [true],
	group: [true, false],
	radio: [true, false],
	unpicked: [false, false],
	'own-radio': [true, false],
	'own-group': [true, false],
	'own-checkbox': [true],
};

const picked = {
	unchecked: [true],
	checkbox: [false],
	switch: [false],
	group: [false, true],
	radio: [false, true],
	unpicked: [false, true],
	'own-radio': [false, true],
	'own-group': [false, true],
	'own-checkbox': [false],
};

const printedValues = {
	unchecked: false,
	checkbox: true,
	switch: true,
	group: ['a'],
	radio: 'a',
	odd: [1],
	off: 'b',
	combobox: 'a',
	'own-radio': 'a',
	'own-group': ['a'],
	'own-checkbox': true,
};

const pickedValues = {
	unchecked: true,
	checkbox: false,
	switch: false,
	group: ['b'],
	radio: 'b',
	unpicked: 'b',
	odd: [1],
	off: 'b',
	combobox: 'a',
	'own-radio': 'b',
	'own-group': ['b'],
	'own-checkbox': false,
};

/** What a visitor can do to the markup while no script runs: press every choice and drop a file. */
function change(root: ParentNode, set: (input: HTMLInputElement, checked: boolean) => void): void {
	for (const name of ['unchecked', 'checkbox', 'switch', 'own-checkbox']) {
		const [input] = inputs(root, name);
		set(input!, !input!.checked);
	}
	for (const name of ['radio', 'unpicked', 'own-radio']) set(inputs(root, name)[1]!, true);
	for (const name of ['group', 'own-group']) {
		set(inputs(root, name)[0]!, false);
		set(inputs(root, name)[1]!, true);
	}
	const [files] = inputs(root, 'files');
	const page = files!.ownerDocument.defaultView!;
	const transfer = new page.DataTransfer();
	transfer.items.add(new page.File(['x'], 'early.txt', { type: 'text/plain' }));
	files!.files = transfer.files;
	root.querySelector<HTMLInputElement>('[data-combobox-input]')!.value = 'Ban';
}

/**
 * The server's markup in a frame, where the scripts load once `act` has run, so the elements upgrade in the order an
 * application's modules define them.
 */
async function loadServed(html: string, when: string, act: (document: Document) => void) {
	const frame = document.createElement('iframe');
	frame.srcdoc = `<!doctype html><html><body>${html}</body></html>`;
	const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
	document.body.append(frame);
	onTestFinished(() => frame.remove());
	await loaded;
	const page = frame.contentWindow as Window &
		typeof globalThis & { snapshot?: () => Snapshot | undefined; failed?: string };
	const errors: string[] = [];
	page.addEventListener('error', (event) => errors.push(event.message));
	act(page.document);

	const script = page.document.createElement('script');
	script.type = 'module';
	const url = new URL('./early-choices-page.ts', import.meta.url).href;
	const delay = when === 'later' ? 500 : 0;
	script.textContent = `import(${JSON.stringify(url)}).then(async ({ assignEngine }) => {
		await new Promise((resolve) => setTimeout(resolve, ${delay}));
		window.snapshot = assignEngine();
	}, (error) => { window.failed = String(error); });`;
	page.document.body.append(script);
	await expect.poll(() => page.snapshot?.() ?? page.failed, { timeout: 10_000 }).toBeTruthy();
	await settled();
	expect(errors).toEqual([]);
	return { document: page.document, snapshot: page.snapshot!() };
}

const press = (document: Document) =>
	change(document, (input, checked) => {
		if (input.checked !== checked) input.click();
	});

test.each(['at once', 'later'])(
	'a choice made before the scripts load is kept, with the engine assigned %s',
	async (when) => {
		const { document, snapshot } = await loadServed(inject('ssrEditableChoicesHtml'), when, press);
		const { files, ...values } = snapshot!.values;

		expect(values).toEqual(pickedValues);
		expect((files as File[] | undefined)?.map((file) => file.name)).toEqual(['early.txt']);
		expect(choices(document)).toEqual(picked);
		expect(fileNames(document)).toEqual(['early.txt']);
		const dirtyFields = new Set(Object.keys(snapshot!.dirty).map((path) => path.split('.')[0]));
		expect([...dirtyFields].sort()).toEqual([...Object.keys(picked), 'files'].sort());
	},
);

test('a form the visitor left alone holds what the server printed, and nothing of theirs', async () => {
	const { document, snapshot } = await loadServed(inject('ssrEditableChoicesHtml'), 'at once', () => {});
	const { files, ...values } = snapshot!.values;

	expect(values).toEqual({ ...printedValues, unpicked: values.unpicked });
	expect(values.unpicked ?? '').toBe('');
	expect(files ?? []).toEqual([]);
	expect(choices(document)).toEqual(printed);
	expect(Object.keys(snapshot!.dirty)).toEqual([]);
});

test.each(['at once', 'later'])(
	'a read-only control changed before the scripts load keeps what the server printed, with the engine assigned %s',
	async (when) => {
		const { document, snapshot } = await loadServed(inject('ssrReadOnlyChoicesHtml'), when, (served) => {
			expect(served.querySelector<HTMLInputElement>('[data-combobox-input]')!.readOnly).toBe(true);
			press(served);
		});
		const { files, ...values } = snapshot!.values;

		expect(values).toEqual(printedValues);
		expect(files ?? []).toEqual([]);
		expect(choices(document)).toEqual(printed);
		expect(fileNames(document)).toEqual([]);
	},
);

/** The server's markup upgraded in this document, where a parent upgrades before the controls inside it. */
async function mountServed(html: string, before: (app: HTMLElement) => void = () => {}) {
	const app = document.createElement('div');
	app.innerHTML = html;
	before(app);
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
	});
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await settled();
	return { app, container: containerOf(app.querySelector('rui-form')!) };
}

const set = (app: HTMLElement) =>
	change(app, (input, checked) => {
		input.checked = checked;
	});

test('a choice made before its control upgrades is kept when the parents upgrade first', async () => {
	const { app, container } = await mountServed(inject('ssrEditableChoicesHtml'), set);
	const { files, ...values } = container.getSnapshot().values;

	expect(values).toEqual(pickedValues);
	expect((files as File[] | undefined)?.map((file) => file.name)).toEqual(['early.txt']);
	expect(choices(app)).toEqual(picked);
});

test('a read-only control changed before it upgrades keeps what the server printed when its field upgrades first', async () => {
	const { app, container } = await mountServed(inject('ssrReadOnlyChoicesHtml'), set);
	const { files, ...values } = container.getSnapshot().values;

	expect(values).toEqual(printedValues);
	expect(files ?? []).toEqual([]);
	expect(choices(app)).toEqual(printed);
});

test('a file dropped on a read-only field is taken off before any engine arrives', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrReadOnlyChoicesHtml');
	set(app);
	expect(fileNames(app)).toEqual(['early.txt']);
	document.body.append(app);
	onTestFinished(() => app.remove());
	await settled();

	expect(fileNames(app)).toEqual([]);
});

test('the default a server printed on a field reaches its control before any engine arrives', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrEditableChoicesHtml');
	document.body.append(app);
	onTestFinished(() => app.remove());

	await expect.poll(() => inputs(app, 'own-text')[0]!.value).toBe('ada');
});

test('a value code wrote into a read-only field stays when the form is moved', async () => {
	const { app, container } = await mountServed(inject('ssrReadOnlyChoicesHtml'));
	container.setValue('checkbox', false);
	container.setValue('switch', false);
	container.setValue('own-radio', 'b');
	await settled();

	app.remove();
	document.body.append(app);
	await settled();

	expect(container.getValue('checkbox')).toBe(false);
	expect(container.getValue('own-radio')).toBe('b');
	expect(inputs(app, 'checkbox')[0]!.checked).toBe(false);
	expect(inputs(app, 'switch')[0]!.checked).toBe(false);
	expect(inputs(app, 'own-radio')[1]!.checked).toBe(true);
});
