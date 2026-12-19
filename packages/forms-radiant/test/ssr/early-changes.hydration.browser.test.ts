import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer';
import { feedInstanceCallbacks } from '@/lib/instance-callbacks';
import { containerOf } from '../components/mount-field';
import { createEarlyChangesEngine } from './early-changes-engine';

const settled = () => new Promise((resolve) => setTimeout(resolve, 300));

/** The server's markup on the page, with no engine yet. */
async function mountWaiting() {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrEarlyChangesHtml');
	document.body.append(app);
	onTestFinished(() => app.remove());
	await settled();
	const field = (name: string) => app.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
	const onChange = vi.fn();
	const changed: (readonly string[] | undefined)[] = [];
	const assignEngine = async () => {
		feedInstanceCallbacks(app.querySelector('se-form-instance')!, { onChange });
		app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createEarlyChangesEngine((context) =>
			changed.push(context.changed),
		);
		const form = app.querySelector('rui-form')!;
		await expect.poll(() => new FormController(form).container).toBeTruthy();
		await settled();
		return containerOf(form);
	};
	return { app, field, onChange, changed, assignEngine };
}

test('a change made before the engine arrived reaches `onChange` and `form_change`', async () => {
	const { field, onChange, changed, assignEngine } = await mountWaiting();
	await userEvent.fill(field('name'), 'Grace');

	await assignEngine();

	expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Grace' }));
	expect(changed).toEqual([expect.arrayContaining(['name'])]);
});

test('a form the user left alone reports no change of theirs when the engine arrives', async () => {
	const { onChange, changed, assignEngine } = await mountWaiting();

	await assignEngine();

	expect(onChange).not.toHaveBeenCalled();
	expect(changed).toEqual([]);
});

test('a read-only field keeps its value through a press made before the engine arrived', async () => {
	const { field, assignEngine } = await mountWaiting();
	await userEvent.click(field('consent'), { force: true });
	await settled();

	const container = await assignEngine();

	expect(container.getValue('consent')).toBe(false);
	expect(field('consent').checked).toBe(false);
});

test('a derived default follows what the user typed into its source before the engine arrived', async () => {
	const { field, assignEngine } = await mountWaiting();
	await userEvent.fill(field('age'), '50');
	field('age').blur();

	const container = await assignEngine();

	await expect.poll(() => container.getValue('years')).toBe(15);
	expect(field('years').value).toBe('15');
	expect(container.getSnapshot().dirty.years).toBeUndefined();
});

test('what the user typed into a derived default before the engine arrived stays theirs', async () => {
	const { field, assignEngine } = await mountWaiting();
	await userEvent.fill(field('years'), '7');
	field('years').blur();

	const container = await assignEngine();
	container.setValue('age', 50);
	await settled();

	expect(container.getValue('years')).toBe(7);
	expect(field('years').value).toBe('7');
});

test('a change to a row the form does not have is dropped, and the rest of the form binds', async () => {
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
	onTestFinished(() => warn.mockRestore());
	const { field, assignEngine } = await mountWaiting();
	await userEvent.fill(field('contacts.5.role'), 'Lead');
	await userEvent.fill(field('name'), 'Grace');

	const container = await assignEngine();

	expect(container.getValue('name')).toBe('Grace');
	expect(container.getValue('contacts')).toHaveLength(1);
	expect(warn.mock.calls.map((call) => String(call.at(-1)))).toContainEqual(
		expect.stringContaining('contacts.5.role'),
	);
});
