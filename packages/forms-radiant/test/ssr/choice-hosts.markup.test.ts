import { expect, test } from 'vitest';
import { renderChoiceSsrHtml } from './render-choice-ssr-html';

const html = renderChoiceSsrHtml();

const hostMarkup = (tag: string) => new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`).exec(html)?.[0] ?? '';

test('a server-rendered select prints its trigger, its options and the chosen one', () => {
	const select = hostMarkup('se-select');

	expect(select).toContain('<rui-select');
	expect(select).toMatch(/data-select-trigger[^>]*>\s*<span[^>]*data-select-value="true">Sales<\/span>/);
	expect(select).toMatch(/role="option" data-value="sales"[^>]*aria-selected="true"/);
	expect(select).toMatch(/role="option" data-value="news"[^>]*aria-selected="false"/);
});

test('a server-rendered combobox prints its input with the chosen label, and its options', () => {
	const combobox = hostMarkup('se-combobox');

	expect(combobox).toContain('<rui-combobox');
	const input = /<input[^>]*data-combobox-input="true"[^>]*>/.exec(combobox)?.[0];
	expect(input).toContain(' value="Support"');
	expect(combobox).toMatch(/role="option" data-value="support"[^>]*aria-selected="true"/);
});

test('a server-rendered radio group prints a native radio per option, the default checked', () => {
	const radio = hostMarkup('se-radio-group');

	expect(radio).toContain('<rui-radio-group');
	expect(radio.match(/<input[^>]*type="radio"[^>]*name="channel"[^>]*>/g)).toHaveLength(3);
	expect(radio).toMatch(/<input[^>]*value="sales" name="channel" checked>/);
	expect(radio).not.toMatch(/value="news" name="channel" checked/);
});
