import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import '@schema-engine/forms-radiant/index.css';
import { createElement } from 'react';
import { createRoot as createReactRoot, type Root } from 'react-dom/client';
import { createRoot as createRadiantRoot } from '@ecopages/jsx/client';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
	ProfileForm as ReactProfileForm,
	SavedProfileForm as ReactSavedProfileForm,
} from './profession-by-country.react';
import {
	ProfileForm as RadiantProfileForm,
	SavedProfileForm as RadiantSavedProfileForm,
} from './profession-by-country.radiant';
import { catalogueServer } from './catalogue-server.helper';

let root: Root | undefined;

afterEach(() => {
	root?.unmount();
	root = undefined;
	document.body.replaceChildren();
	catalogueServer.latency = 200;
	catalogueServer.outcome = 'ok';
	catalogueServer.requests.length = 0;
});

const found = <T>(read: () => T | null | undefined | false) =>
	vi.waitFor(() => {
		const value = read();
		if (!value) throw new Error('not there yet');
		return value;
	});

/** How a test drives the form in one renderer: the select with an id, its options as the visitor reads them, and its choice. */
interface Driver {
	mount(saved: boolean): Promise<HTMLElement>;
	/** The options the select offers right now. */
	options(host: HTMLElement, id: string): Promise<string[]>;
	/** Opens the select once and waits until it offers `labels`, so that only the read of the list repeats. */
	offers(host: HTMLElement, id: string, labels: string[], timeout?: number): Promise<void>;
	choose(host: HTMLElement, id: string, label: string): Promise<void>;
	/** Chooses several options of a select that takes several, in one visit to its list. */
	chooseMany(host: HTMLElement, id: string, labels: string[]): Promise<void>;
	chosen(host: HTMLElement, id: string): string;
	submit(host: HTMLElement): Promise<void>;
}

const labelsOf = (options: Iterable<Element> | undefined) =>
	[...(options ?? [])].map((option) => option.textContent?.trim() ?? '');

const openSelect = async (host: HTMLElement, id: string) => {
	const trigger = await found(() => host.querySelector<HTMLElement>(`[role="combobox"]#${id}`));
	await userEvent.click(trigger);
	return trigger;
};

const listedBy = (trigger: HTMLElement) =>
	labelsOf(document.getElementById(trigger.getAttribute('aria-controls') ?? '')?.querySelectorAll('[role="option"]'));

const closeSelect = async (trigger: HTMLElement) => {
	await userEvent.keyboard('{Escape}');
	await vi.waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'));
};

const react: Driver = {
	async mount(saved) {
		const host = document.createElement('div');
		document.body.append(host);
		root = createReactRoot(host);
		root.render(createElement(saved ? ReactSavedProfileForm : ReactProfileForm));
		await found(() => host.querySelector('form'));
		return host;
	},
	async options(host, id) {
		const trigger = await openSelect(host, id);
		await new Promise((resolve) => setTimeout(resolve, 150));
		const labels = listedBy(trigger);
		await closeSelect(trigger);
		return labels;
	},
	async offers(host, id, labels, timeout) {
		const trigger = await openSelect(host, id);
		await vi.waitFor(() => expect(listedBy(trigger)).toEqual(labels), { timeout });
		await closeSelect(trigger);
	},
	async choose(host, id, label) {
		const trigger = await found(() => host.querySelector<HTMLElement>(`[role="combobox"]#${id}`));
		await userEvent.click(trigger);
		const list = await found(() => document.getElementById(trigger.getAttribute('aria-controls') ?? ''));
		await userEvent.click(
			await found(() =>
				[...list.querySelectorAll<HTMLElement>('[role="option"]')].find(
					(option) => option.textContent?.trim() === label,
				),
			),
		);
	},
	async chooseMany(host, id, labels) {
		const trigger = await found(() => host.querySelector<HTMLElement>(`[role="combobox"]#${id}`));
		await userEvent.click(trigger);
		const list = await found(() => document.getElementById(trigger.getAttribute('aria-controls') ?? ''));
		for (const label of labels) {
			await userEvent.click(
				await found(() =>
					[...list.querySelectorAll<HTMLElement>('[role="option"]')].find(
						(option) => option.textContent?.trim() === label,
					),
				),
			);
		}
		await userEvent.keyboard('{Escape}');
		await vi.waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'));
	},
	chosen: (host, id) =>
		host.querySelector(`[role="combobox"]#${id} [data-slot="select-value"]`)?.textContent?.trim() ??
		host.querySelector(`[role="combobox"]#${id}`)?.textContent?.trim() ??
		'',
	submit: (host) => userEvent.click(host.querySelector<HTMLElement>('button[type="submit"]')!),
};

/** The field of a Radiant select: the `se-field` whose label is the one the visitor reads. */
const fieldLabelled = (host: HTMLElement, id: string) =>
	[...host.querySelectorAll('se-field')].find((field) =>
		field.querySelector('.rui-label')?.textContent?.trim().toLowerCase().includes(id),
	);

const optionsIn = (host: HTMLElement, id: string) =>
	labelsOf(fieldLabelled(host, id)?.querySelectorAll('[role="option"]'));

const radiant: Driver = {
	async mount(saved) {
		const host = document.createElement('div');
		document.body.append(host);
		createRadiantRoot(host).render(saved ? RadiantSavedProfileForm() : RadiantProfileForm());
		await found(() => fieldLabelled(host, 'profession')?.querySelector('[data-select-trigger]'));
		return host;
	},
	options: async (host, id) => optionsIn(host, id),
	async offers(host, id, labels, timeout) {
		await vi.waitFor(() => expect(optionsIn(host, id)).toEqual(labels), { timeout });
	},
	async choose(host, id, label) {
		const field = fieldLabelled(host, id)!;
		await userEvent.click(field.querySelector<HTMLElement>('[data-select-trigger]')!);
		await userEvent.click(
			await found(() =>
				[...field.querySelectorAll<HTMLElement>('[role="option"]')].find(
					(option) => option.textContent?.trim() === label,
				),
			),
		);
	},
	async chooseMany(host, id, labels) {
		const field = fieldLabelled(host, id)!;
		await userEvent.click(field.querySelector<HTMLElement>('[data-select-trigger]')!);
		for (const label of labels) {
			await userEvent.click(
				await found(() =>
					[...field.querySelectorAll<HTMLElement>('[role="option"]')].find(
						(option) => option.textContent?.trim() === label,
					),
				),
			);
		}
		await userEvent.keyboard('{Escape}');
	},
	chosen: (host, id) => fieldLabelled(host, id)?.querySelector('[data-select-value]')?.textContent?.trim() ?? '',
	submit: (host) => userEvent.click(host.querySelector<HTMLElement>('button[type="submit"], [type="submit"]')!),
};

describe.each([
	['React', react],
	['Radiant', radiant],
])('the profile in the %s example', (_renderer, driver) => {
	test('asks for the professions and the languages of the country, and shows them when the answers land', async () => {
		catalogueServer.latency = 1500;
		const host = await driver.mount(false);
		await driver.choose(host, 'country', 'Netherlands');
		await driver.choose(host, 'edition', '2025');
		expect(await driver.options(host, 'profession')).toEqual([]);

		await driver.offers(host, 'profession', ['Baker', 'Tailor'], 8000);
		await driver.offers(host, 'languages', ['Dutch', 'English'], 8000);
	});

	test('refreshes the list when the edition changes, keeps the profession it no longer holds and refuses to save it', async () => {
		const host = await driver.mount(false);
		await driver.choose(host, 'country', 'Netherlands');
		await driver.choose(host, 'edition', '2025');
		await driver.offers(host, 'profession', ['Baker', 'Tailor'], 8000);
		await driver.choose(host, 'profession', 'Tailor');
		expect(driver.chosen(host, 'profession')).toBe('Tailor');

		await driver.choose(host, 'edition', '2026');
		await driver.offers(host, 'profession', ['Baker', 'Developer'], 8000);
		expect(driver.chosen(host, 'profession')).not.toContain('Tailor');
		await driver.submit(host);
		await vi.waitFor(() => expect(host.querySelector('[aria-invalid="true"]')).not.toBeNull());

		await driver.choose(host, 'profession', 'Developer');
		expect(driver.chosen(host, 'profession')).toBe('Developer');
	});

	test('takes several languages from the list of the country', async () => {
		const host = await driver.mount(false);
		await driver.choose(host, 'country', 'Germany');
		await driver.offers(host, 'languages', ['German', 'English'], 8000);
		await driver.chooseMany(host, 'languages', ['German', 'English']);
		await vi.waitFor(() => expect(driver.chosen(host, 'languages')).toContain('German'));
		expect(driver.chosen(host, 'languages')).toContain('English');
	});

	test('starts from a saved profile and shows its profession once the list that holds it has landed', async () => {
		catalogueServer.latency = 800;
		const host = await driver.mount(true);
		expect(driver.chosen(host, 'profession')).not.toContain('Tailor');
		await vi.waitFor(() => expect(driver.chosen(host, 'profession')).toBe('Tailor'), { timeout: 8000 });
		await vi.waitFor(() => expect(driver.chosen(host, 'languages')).toContain('Dutch'), { timeout: 8000 });
		expect(driver.chosen(host, 'languages')).toContain('English');
	});

	test('offers nothing to choose and keeps the profession when the server fails', async () => {
		catalogueServer.outcome = 'server-error';
		const host = await driver.mount(true);
		await vi.waitFor(() => expect(catalogueServer.requests.length).toBeGreaterThan(1));
		await new Promise((resolve) => setTimeout(resolve, 600));
		expect(await driver.options(host, 'profession')).toEqual([]);
		await driver.submit(host);
		await vi.waitFor(() => expect(host.querySelector('[aria-invalid="true"]')).not.toBeNull());
	});
});
