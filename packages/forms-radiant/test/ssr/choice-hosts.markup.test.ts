import { describe, expect, test } from 'vitest';
import { renderChoiceSsrHtml, renderOrphanSsrHtml } from './render-choice-ssr-html';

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

describe('a server-rendered bound choice that holds a value no option has', () => {
	const orphan = renderOrphanSsrHtml();
	const part = (tag: string) => new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`).exec(orphan)?.[0] ?? '';

	test('prints the options of the answer, none of them selected, and no label for the value', () => {
		const select = part('se-select');
		expect(select.match(/role="option" data-value="(siamese|persian)"/g)).toHaveLength(2);
		expect(select).not.toMatch(/aria-selected="true"/);
		expect(select).not.toContain('Labrador');
		const combobox = part('se-combobox');
		expect(combobox.match(/role="option" data-value="(siamese|persian)"/g)).toHaveLength(2);
		expect(combobox).not.toMatch(/aria-selected="true"/);
		const input = /<input[^>]*data-combobox-input="true"[^>]*>/.exec(combobox)?.[0];
		expect(input).toBeDefined();
		expect(input).not.toMatch(/ value="[^"]/);
		const radios = part('se-radio-group').match(/<input[^>]*type="radio"[^>]*>/g);
		expect(radios).toHaveLength(2);
		expect(radios?.filter((radio) => / checked/.test(radio))).toEqual([]);
	});
});
