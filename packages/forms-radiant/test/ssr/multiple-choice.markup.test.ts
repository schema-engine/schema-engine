import { expect, test } from 'vitest';
import { renderMultipleChoiceSsrHtml } from './render-multiple-choice-ssr-html';

const html = renderMultipleChoiceSsrHtml();

const hostMarkup = (tag: string) => new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`).exec(html)?.[0] ?? '';

test.each([
	['se-select', 'data-select-value'],
	['se-combobox', 'data-combobox-value'],
])('a server-rendered multiple %s prints the container its chips are painted into, inside its value', (host, value) => {
	const markup = hostMarkup(host);

	expect(markup).toMatch(new RegExp(`${value}[^>]*>\\s*<div class="rui-tag-group" data-tag-group`));
});

test.each(['se-select', 'se-combobox'])(
	'a server-rendered multiple %s prints a chip for each chosen option',
	(host) => {
		const chips = [...hostMarkup(host).matchAll(/data-tag\b[^>]*data-value="([^"]*)"/g)].map((chip) => chip[1]);

		expect(chips).toEqual(['news', 'support']);
	},
);

test('no host of a multiple select or combobox is a rui-tag-group', () => {
	expect(html).not.toContain('<rui-tag-group');
});
