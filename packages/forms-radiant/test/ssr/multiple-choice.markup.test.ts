import { expect, test } from 'vitest';
import { renderChoiceDescriptionSsrHtml } from './render-choice-ssr-html';
import { renderMultipleChoiceSsrHtml } from './render-multiple-choice-ssr-html';

const html = renderMultipleChoiceSsrHtml();

const hostMarkup = (tag: string, markup = html) => new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`).exec(markup)?.[0] ?? '';

const removeButtons = (markup: string) => markup.match(/<button\b[^>]*data-tag-remove[^>]*>/g) ?? [];

test.each([
	['se-select', 'data-select-value'],
	['se-combobox', 'data-combobox-value'],
])('a server-rendered multiple %s prints the container its chips are painted into, inside its value', (host, value) => {
	const markup = hostMarkup(host);

	expect(markup).toMatch(new RegExp(`${value}[^>]*>\\s*<div class="rui-tag-group" data-tag-group`));
});

test.each(['se-select', 'se-combobox'])(
	'a server-rendered multiple %s prints a chip for each chosen option, in the order of its value',
	(host) => {
		const chips = [...hostMarkup(host).matchAll(/data-tag\b[^>]*data-value="([^"]*)"/g)].map((chip) => chip[1]);

		expect(chips).toEqual(['support', 'news']);
	},
);

test.each(['se-select', 'se-combobox'])(
	'a server-rendered disabled multiple %s prints chips whose remove buttons are disabled',
	(host) => {
		const buttons = removeButtons(hostMarkup(host, renderMultipleChoiceSsrHtml({ disabled: true })));

		expect(buttons).toHaveLength(2);
		for (const button of buttons) expect(button).toMatch(/\sdisabled[\s=>]/);
		for (const button of removeButtons(hostMarkup(host))) expect(button).not.toMatch(/\sdisabled[\s=>]/);
	},
);

test('no host of a multiple select or combobox is a rui-tag-group', () => {
	expect(html).not.toContain('<rui-tag-group');
});

test.each([
	['select and combobox', () => html, '["support","news"]', 2],
	['checkbox group', () => renderChoiceDescriptionSsrHtml(), '["email"]', 1],
])('a multiple %s field seeds the list its value is, not the list joined into one text', (_, markup, list, count) => {
	const seeded = `data-default-value="${list.replaceAll('"', '&quot;')}"`;

	expect(markup().split(seeded)).toHaveLength(count + 1);
});
