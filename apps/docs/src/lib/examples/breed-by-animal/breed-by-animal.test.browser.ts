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
	BreedPicker as ReactBreedPicker,
	FetchedBreedPicker as ReactFetchedBreedPicker,
	WrittenBreedPicker as ReactWrittenBreedPicker,
} from './breed-by-animal.react';
import {
	BreedPicker as RadiantBreedPicker,
	FetchedBreedPicker as RadiantFetchedBreedPicker,
	WrittenBreedPicker as RadiantWrittenBreedPicker,
} from './breed-by-animal.radiant';
import { breedsServer } from './breeds-server.helper';

let root: Root | undefined;

afterEach(() => {
	root?.unmount();
	root = undefined;
	document.body.replaceChildren();
	breedsServer.latency = 200;
	breedsServer.outcome = 'ok';
	breedsServer.requests.length = 0;
});

const found = <T>(read: () => T | null | undefined | false) =>
	vi.waitFor(() => {
		const value = read();
		if (!value) throw new Error('not there yet');
		return value;
	});

/** How a test drives the form in one renderer: the select with an id, its options as the visitor reads them, and its choice. */
interface Driver {
	mount(source: 'table' | 'server' | 'written'): Promise<HTMLElement>;
	/** The options the select offers right now. */
	options(host: HTMLElement, id: string): Promise<string[]>;
	/** Opens the select once and waits until it offers `labels`, so that only the read of the list repeats. */
	offers(host: HTMLElement, id: string, labels: string[], timeout?: number): Promise<void>;
	choose(host: HTMLElement, id: string, label: string): Promise<void>;
	chosen(host: HTMLElement, id: string): string;
	submit(host: HTMLElement): Promise<void>;
}

const reactPickers = { table: ReactBreedPicker, server: ReactFetchedBreedPicker, written: ReactWrittenBreedPicker };
const radiantPickers = {
	table: RadiantBreedPicker,
	server: RadiantFetchedBreedPicker,
	written: RadiantWrittenBreedPicker,
};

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
	async mount(source) {
		const host = document.createElement('div');
		document.body.append(host);
		root = createReactRoot(host);
		root.render(createElement(reactPickers[source]));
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
	chosen: (host, id) =>
		host.querySelector(`[role="combobox"]#${id} [data-slot="select-value"]`)?.textContent?.trim() ?? '',
	submit: (host) => userEvent.click(host.querySelector<HTMLElement>('button[type="submit"]')!),
};

/** The field of a Radiant select: the `se-field` whose label is the one the visitor reads. */
const fieldLabelled = (host: HTMLElement, id: string) =>
	[...host.querySelectorAll('se-field')].find((field) =>
		field.querySelector('.rui-label')?.textContent?.trim().toLowerCase().startsWith(id),
	);

const optionsIn = (host: HTMLElement, id: string) =>
	labelsOf(fieldLabelled(host, id)?.querySelectorAll('[role="option"]'));

const radiant: Driver = {
	async mount(source) {
		const host = document.createElement('div');
		document.body.append(host);
		createRadiantRoot(host).render(radiantPickers[source]());
		await found(() => fieldLabelled(host, 'breed')?.querySelector('[data-select-trigger]'));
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
	chosen: (host, id) => fieldLabelled(host, id)?.querySelector('[data-select-value]')?.textContent?.trim() ?? '',
	submit: (host) => userEvent.click(host.querySelector<HTMLElement>('button[type="submit"], [type="submit"]')!),
};

describe.each([
	['React', react],
	['Radiant', radiant],
])('the breeds looked up in a table in the %s example', (_renderer, driver) => {
	test('has no breed to choose from until the animal is chosen, then the breeds of the animal, then of the next', async () => {
		const host = await driver.mount('table');
		expect(await driver.options(host, 'breed')).toEqual([]);

		await driver.choose(host, 'animal', 'Dog');
		await driver.offers(host, 'breed', ['Labrador', 'Pug']);

		await driver.choose(host, 'animal', 'Cat');
		await driver.offers(host, 'breed', ['Siamese', 'Persian']);
	});

	test('keeps a breed the next animal does not have, shows nothing for it, and refuses to save it', async () => {
		const host = await driver.mount('table');
		await driver.choose(host, 'animal', 'Dog');
		await driver.offers(host, 'breed', ['Labrador', 'Pug']);
		await driver.choose(host, 'breed', 'Pug');
		expect(driver.chosen(host, 'breed')).toBe('Pug');

		await driver.choose(host, 'animal', 'Cat');
		await driver.offers(host, 'breed', ['Siamese', 'Persian']);
		expect(driver.chosen(host, 'breed')).not.toContain('Pug');
		await driver.submit(host);
		await vi.waitFor(() =>
			expect(host.querySelector('[role="alert"], [data-field-error], [aria-invalid="true"]')).not.toBeNull(),
		);

		await driver.choose(host, 'breed', 'Persian');
		expect(driver.chosen(host, 'breed')).toBe('Persian');
	});
});

describe.each([
	['React', react],
	['Radiant', radiant],
])('the breeds asked of a server in the %s example', (_renderer, driver) => {
	test('shows the breeds the server answered, and the old ones until the new answer lands', async () => {
		breedsServer.latency = 1500;
		const host = await driver.mount('server');
		await driver.choose(host, 'animal', 'Dog');
		expect(await driver.options(host, 'breed')).toEqual([]);
		await driver.offers(host, 'breed', ['Labrador', 'Pug'], 5000);

		await driver.choose(host, 'animal', 'Cat');
		expect(await driver.options(host, 'breed')).toEqual(['Labrador', 'Pug']);
		await driver.offers(host, 'breed', ['Siamese', 'Persian'], 5000);
		expect(await driver.options(host, 'breed'), 'opened after the answer').toEqual(['Siamese', 'Persian']);
		expect(breedsServer.requests.map(({ animal }) => animal)).toEqual(['dog', 'cat']);
	});

	test('drops the answer of an animal the visitor has already left', async () => {
		breedsServer.latency = 500;
		const host = await driver.mount('server');
		await driver.choose(host, 'animal', 'Dog');
		await vi.waitFor(() => expect(breedsServer.requests).toHaveLength(1));
		await driver.choose(host, 'animal', 'Cat');
		await vi.waitFor(() => expect(breedsServer.requests.map(({ aborted }) => aborted)).toEqual([true, false]));
		await driver.offers(host, 'breed', ['Siamese', 'Persian'], 5000);
	});

	test('shows no breed and no engine text when the server fails, and recovers with the next animal', async () => {
		breedsServer.outcome = 'server-error';
		const host = await driver.mount('server');
		await driver.choose(host, 'animal', 'Dog');
		await vi.waitFor(() => expect(breedsServer.requests).toHaveLength(1));
		await new Promise((resolve) => setTimeout(resolve, 500));
		expect(await driver.options(host, 'breed')).toEqual([]);

		breedsServer.outcome = 'ok';
		await driver.choose(host, 'animal', 'Cat');
		await driver.offers(host, 'breed', ['Siamese', 'Persian'], 5000);
	});
});

describe.each([
	['React', react],
	['Radiant', radiant],
])('the breeds written in the form in the %s example', (_renderer, driver) => {
	test('offers the breeds the document writes for the animal chosen', async () => {
		const host = await driver.mount('written');
		expect(await driver.options(host, 'breed')).toEqual([]);

		await driver.choose(host, 'animal', 'Dog');
		await driver.offers(host, 'breed', ['Labrador', 'Pug']);
		await driver.choose(host, 'breed', 'Pug');
		expect(driver.chosen(host, 'breed')).toBe('Pug');

		await driver.choose(host, 'animal', 'Cat');
		await driver.offers(host, 'breed', ['Siamese', 'Persian']);
		expect(driver.chosen(host, 'breed')).not.toContain('Pug');
	});
});
