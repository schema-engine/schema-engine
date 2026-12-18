import { createElement } from 'react';
import { createRoot as createReactRoot, type Root } from 'react-dom/client';
import { createRoot as createRadiantRoot } from '@ecopages/jsx/client';
import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { PensionQuote as ReactPensionQuote } from './derived-content.react';
import { PensionQuote as RadiantPensionQuote } from './derived-content.radiant';
import { quotes, type Quote } from './quote';

let root: Root | undefined;

afterEach(() => {
	root?.unmount();
	root = undefined;
	document.body.replaceChildren();
});

interface Driver {
	mount(): Promise<HTMLElement>;
	unmount(host: HTMLElement): void;
}

const react: Driver = {
	async mount() {
		const host = document.createElement('div');
		document.body.append(host);
		root = createReactRoot(host);
		root.render(createElement(ReactPensionQuote));
		await expect.poll(() => host.querySelector('form')).toBeTruthy();
		return host;
	},
	unmount() {
		root?.unmount();
		root = undefined;
	},
};

const radiant: Driver = {
	async mount() {
		const host = document.createElement('div');
		document.body.append(host);
		createRadiantRoot(host).render(RadiantPensionQuote());
		await expect.poll(() => host.querySelector('input[name="age"]')).toBeTruthy();
		return host;
	},
	unmount(host) {
		host.replaceChildren();
	},
};

const line = (host: HTMLElement) => host.querySelector('output')?.textContent?.trim() ?? '';
const announce = (insured: number | undefined) =>
	quotes.dispatchEvent(new CustomEvent<Quote>('quote', { detail: { insured } }));

describe.each([
	['React', react],
	['Radiant', radiant],
])('the pension quote in the %s example', (_renderer, driver) => {
	test('shows the insured sum the action read as the visitor fills in the form', async () => {
		const host = await driver.mount();
		expect(line(host)).toBe('Fill in your age and salary.');

		await userEvent.type(host.querySelector('input[name="age"]')!, '45');
		await userEvent.type(host.querySelector('input[name="salary"]')!, '40000');

		await expect.poll(() => line(host)).toBe('You could be insured for 400000.');
	});

	test('stops listening once it has left the page', async () => {
		const host = await driver.mount();
		announce(1);
		await expect.poll(() => line(host)).toBe('You could be insured for 1.');
		const output = host.querySelector('output')!;
		driver.unmount(host);
		announce(2);
		await Promise.resolve();
		expect(output.textContent).not.toContain('2');
	});
});
