import { expect, test } from 'vitest';
import { renderChoiceDescriptionSsrHtml } from './render-choice-ssr-html';

const html = renderChoiceDescriptionSsrHtml();

const hostMarkup = (tag: string) => new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`).exec(html)?.[0] ?? '';

/** The text of the element with `id`, which is how the server markup says what describes an option. */
const textOfId = (markup: string, id: string): string =>
	new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(markup)?.[1]?.trim() ?? '';

/** The first `tag` element in `markup` that has `attribute` set to `value`. */
const tagWith = (markup: string, tag: string, attribute: string, value: string): string =>
	new RegExp(`<${tag}\\b[^>]*\\b${attribute}="${value}"[^>]*>`).exec(markup)?.[0] ?? '';

const describedBy = (tag: string): string | undefined => /aria-describedby="([^"]*)"/.exec(tag)?.[1];

test.each([
	['se-radio-group', 'radio'],
	['se-checkbox-group', 'checkbox'],
])('a server-rendered %s prints the description of an option and links its %s to it', (host, type) => {
	const markup = hostMarkup(host);

	const described = tagWith(markup, 'input', 'value', 'email');
	expect(described).toContain(`type="${type}"`);
	const ids = (describedBy(described) ?? '').split(/\s+/).filter(Boolean);
	expect(ids.map((id) => textOfId(markup, id))).toContain('One message a week');

	const plain = tagWith(markup, 'input', 'value', 'sms');
	expect(plain).toContain(`type="${type}"`);
	expect(describedBy(plain)).toBeUndefined();
	expect(markup.match(/data-option-description/g)).toHaveLength(1);
});

test.each(['se-select', 'se-combobox'])(
	'a server-rendered %s prints the description of an option and links the option to it',
	(host) => {
		const markup = hostMarkup(host);

		const described = tagWith(markup, '[a-z]+', 'data-value', 'email');
		expect(described).toContain('role="option"');
		const ids = (describedBy(described) ?? '').split(/\s+/).filter(Boolean);
		expect(ids.map((id) => textOfId(markup, id))).toContain('One message a week');

		const plain = tagWith(markup, '[a-z]+', 'data-value', 'sms');
		expect(plain).toContain('role="option"');
		expect(describedBy(plain)).toBeUndefined();
		expect(markup.match(/data-option-description/g)).toHaveLength(1);
	},
);

test('the trigger of a server-rendered select and the input of a combobox show the label alone', () => {
	const trigger = /data-select-trigger[^>]*>[\s\S]*?<\/button>/.exec(hostMarkup('se-select'))?.[0] ?? '';
	expect(trigger).toContain('Email');
	expect(trigger).not.toContain('One message a week');

	const input = /<input[^>]*data-combobox-input="true"[^>]*>/.exec(hostMarkup('se-combobox'))?.[0] ?? '';
	expect(input).toContain(' value="Email"');
	expect(input).not.toContain('One message a week');
});
