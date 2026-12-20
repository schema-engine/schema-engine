import { createElement } from 'react';
import { createRoot as createReactRoot, type Root } from 'react-dom/client';
import { createRoot as createRadiantRoot } from '@ecopages/jsx/client';
import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { PensionQuote as ReactPensionQuote } from './derived-content.react';
import { PensionQuote as RadiantPensionQuote } from './derived-content.radiant';
import { projectionServer } from './projection-server.helper';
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

const quoteLine = (host: HTMLElement) => [...host.querySelectorAll('output')].at(-1);
const line = (host: HTMLElement) => quoteLine(host)?.textContent?.trim() ?? '';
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
		const output = quoteLine(host)!;
		driver.unmount(host);
		announce(2);
		await Promise.resolve();
		expect(output.textContent).not.toContain('2');
	});
});

/** The control a label names, which a number field's own `name` does not reach in both renderers. */
const input = (host: HTMLElement, label: string) =>
	[...host.querySelectorAll('label')].find((each) => each.textContent?.startsWith(label))!
		.control as HTMLInputElement;
/** What a field shows, without the grouping a number field may add. */
const digits = (host: HTMLElement, label: string) => input(host, label).value.replace(/\D/g, '');
const changed = (host: HTMLElement) => host.querySelector('[data-testid="changed"]')?.textContent;

async function replace(host: HTMLElement, name: string, text: string): Promise<void> {
	await userEvent.tripleClick(input(host, name));
	await userEvent.keyboard(text);
	await userEvent.tab();
}

describe.each([
	['React', react],
	['Radiant', radiant],
])('the fields a derivation fills in, in the %s example', (_renderer, driver) => {
	test('follow it until the visitor edits them, and again after starting over', async () => {
		const host = await driver.mount();
		const expectFields = async (years: string, insured: string, edited: string) => {
			await expect
				.poll(() => [digits(host, 'Years to work'), digits(host, 'Insured sum')])
				.toEqual([years, insured]);
			await expect.poll(() => changed(host)).toBe(`You changed: ${edited}`);
		};
		expect(input(host, 'Insured sum').readOnly).toBe(true);

		await replace(host, 'Your age', '45');
		await replace(host, 'Yearly salary', '40000');
		await expectFields('20', '400000', 'age, salary');

		await replace(host, 'Years to work', '10');
		await replace(host, 'Your age', '50');
		await expectFields('10', '200000', 'age, years, salary');

		await userEvent.click([...host.querySelectorAll('button')].find((b) => b.textContent === 'Start over')!);
		await expectFields('', '', 'nothing');

		await replace(host, 'Your age', '50');
		await replace(host, 'Yearly salary', '40000');
		await expectFields('15', '300000', 'age, salary');
	});
});

const chart = (host: HTMLElement) => host.querySelector<HTMLElement>('figure[aria-label="Capital by year"]');
const figures = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>('p[data-status]')];

describe.each([
	['React', react],
	['Radiant', radiant],
])('the elements bound to a result in the %s example', (_renderer, driver) => {
	afterEach(() => {
		projectionServer.latency = 200;
		projectionServer.outcome = 'ok';
	});

	test('are idle until the form is filled in, then pending while the server answers, then ready', async () => {
		projectionServer.latency = 600;
		const host = await driver.mount();
		await expect.poll(() => chart(host)?.dataset.status).toBe('idle');
		expect(chart(host)?.textContent).toContain('The projection appears');
		expect(figures(host).map((figure) => figure.dataset.status)).toEqual(['idle']);

		await userEvent.type(host.querySelector('input[name="age"]')!, '45');
		await userEvent.type(host.querySelector('input[name="salary"]')!, '40000');

		await expect.poll(() => chart(host)?.dataset.status).toBe('pending');
		expect(chart(host)?.getAttribute('aria-busy')).toBe('true');
		expect(figures(host)[0]?.querySelector('output')?.getAttribute('aria-busy')).toBe('true');

		await expect.poll(() => chart(host)?.dataset.status, { timeout: 5000 }).toBe('ready');
		expect(chart(host)?.hasAttribute('aria-busy')).toBe(false);
		expect(chart(host)?.querySelectorAll('li')).toHaveLength(5);
		expect(figures(host)[0]?.textContent).toContain('1667');
	});

	test('are error when the server fails, and recover when the inputs change', async () => {
		projectionServer.outcome = 'server-error';
		const host = await driver.mount();
		await userEvent.type(host.querySelector('input[name="age"]')!, '45');
		await userEvent.type(host.querySelector('input[name="salary"]')!, '40000');
		await expect.poll(() => chart(host)?.dataset.status, { timeout: 5000 }).toBe('error');
		expect(figures(host)[0]?.dataset.status).toBe('error');

		projectionServer.outcome = 'ok';
		await userEvent.type(host.querySelector('input[name="salary"]')!, '0');
		await expect.poll(() => chart(host)?.dataset.status, { timeout: 5000 }).toBe('ready');
	});
});
