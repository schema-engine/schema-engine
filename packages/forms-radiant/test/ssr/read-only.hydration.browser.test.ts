import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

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

const values = {
	unchecked: false,
	checkbox: true,
	switch: true,
	group: ['a'],
	radio: 'a',
	combobox: 'a',
	'own-radio': 'a',
	'own-group': ['a'],
	'own-checkbox': true,
};

/** Changes every choice, as the native controls let a visitor do while no script guards them. */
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
	const combobox = root.querySelector<HTMLInputElement>('[data-combobox-input]')!;
	combobox.value = 'Ban';
}

test.each(['at once', 'later'])(
	'a read-only control changed before the scripts load keeps what the server printed, with the engine assigned %s',
	async (when) => {
		const frame = document.createElement('iframe');
		frame.srcdoc = `<!doctype html><html><body>${inject('ssrReadOnlyHtml')}</body></html>`;
		const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
		document.body.append(frame);
		onTestFinished(() => frame.remove());
		await loaded;
		const page = frame.contentWindow as Window &
			typeof globalThis & { values?: () => Readonly<Record<string, unknown>> | undefined; failed?: string };
		const errors: string[] = [];
		page.addEventListener('error', (event) => errors.push(event.message));
		change(page.document, (input, checked) => {
			if (input.checked !== checked) input.click();
		});
		expect(choices(page.document)).not.toEqual(printed);

		const script = page.document.createElement('script');
		script.type = 'module';
		const url = new URL('./read-only-page.ts', import.meta.url).href;
		const delay = when === 'later' ? 500 : 0;
		script.textContent = `import(${JSON.stringify(url)}).then(async ({ assignEngine }) => {
			await new Promise((resolve) => setTimeout(resolve, ${delay}));
			window.values = assignEngine();
		}, (error) => { window.failed = String(error); });`;
		page.document.body.append(script);
		await expect.poll(() => page.values?.() ?? page.failed, { timeout: 10_000 }).toBeTruthy();
		await settled();

		expect(errors).toEqual([]);
		expect(page.values!()).toEqual(values);
		expect(choices(page.document)).toEqual(printed);
	},
);

/** The server's markup upgraded in this document, where a parent upgrades before the controls inside it. */
async function mountServed(before: (app: HTMLElement) => void = () => {}) {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrReadOnlyHtml');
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

test('a read-only control changed before it upgrades keeps what the server printed when its field upgrades first', async () => {
	const { app, container } = await mountServed((served) =>
		change(served, (input, checked) => {
			input.checked = checked;
		}),
	);

	expect(container.getSnapshot().values).toEqual(values);
	expect(choices(app)).toEqual(printed);
});

test('a value code wrote into a read-only field stays when the form is moved', async () => {
	const { app, container } = await mountServed();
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
