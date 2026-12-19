import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRendererElement } from '@/components/internals/form-renderer';
import { containerOf } from '../components/mount-field';
import { createRosterEngine } from '../support/roster-form';

async function hydrate() {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrRosterHtml').replaceAll('<\\/script>', '</script>');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createRosterEngine();
	onTestFinished(() => app.remove());
	document.body.append(app);
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	const click = (text: string) =>
		[...app.querySelectorAll('button')].find((button) => button.textContent?.includes(text))!.click();
	return { app, click, values: () => containerOf(form.host).getSnapshot().values };
}

test('a hydrated array of an application, whose schema and render are its own, adds a row its render shows', async () => {
	const { app, click, values } = await hydrate();
	const labels = () =>
		[...app.querySelectorAll('legend')].filter((legend) => legend.textContent!.includes('Roster cells'));
	expect(labels()).toHaveLength(1);
	expect(app.querySelector<HTMLInputElement>('input[name="people.0.0"]')?.value).toBe('a');

	click('Add person');

	await expect.poll(() => values().people).toEqual([['a'], []]);
	await expect.poll(labels).toHaveLength(2);
});

test('each of two hydrated arrays of the same name without an id adds a row of its own shape', async () => {
	const { click, values } = await hydrate();

	click('Add line');
	await expect.poll(() => values().items).toEqual(['x', 'new line']);

	click('Add grid row');
	await expect.poll(() => values().items).toEqual(['x', 'new line', []]);
});

test('an array inside a hydrated server row, and inside a row added since, adds a row of its shape', async () => {
	const { app, click, values } = await hydrate();
	const addShift = (row: number) =>
		[...app.querySelectorAll('button')].filter((button) => button.textContent?.includes('Add shift'))[row]!.click();

	addShift(1);
	await expect
		.poll(() => values().teams)
		.toEqual([
			{ team: 'first', shifts: [] },
			{ team: 'second', shifts: [[]] },
		]);

	click('Add team');
	await expect.poll(() => app.querySelectorAll('input[name$=".team"]')).toHaveLength(3);
	addShift(2);
	await expect.poll(() => (values().teams as { shifts: unknown }[])[2]!.shifts).toEqual([[]]);
});

test('a child the engine refuses is rendered as given, and the array still hydrates and adds rows', async () => {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	const { click, values } = await hydrate();

	click('Add tag');

	await expect.poll(() => values().tags).toEqual(['t', '']);
	expect(error).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('array child'), expect.anything());
});
