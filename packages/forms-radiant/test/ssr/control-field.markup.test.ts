import { expect, test } from 'vitest';
import { renderControlFieldSsrHtml } from './render-control-field-ssr-html';

const html = renderControlFieldSsrHtml();

const hostMarkup = (tag: string, name: string, markup = html) =>
	new RegExp(`<${tag}\\b[^>]*name="${name}"[\\s\\S]*?</${tag}>`).exec(markup)?.[0] ?? '';

test('a server render prints the custom markup and the chosen option of an outside select', () => {
	const select = hostMarkup('acme-select', 'one');

	expect(select).toContain('class="acme-select"');
	expect(select).toContain('<rui-select');
	expect(select).toMatch(/data-select-value="true">Two<\/span>/);
});

const chips = (markup: string) =>
	[...markup.matchAll(/<span\b[^>]*\bdata-tag="true"[^>]*\bdata-value="([^"]*)"/g)].map((chip) => chip[1]);

const removeButtons = (markup: string) => markup.match(/<button\b[^>]*data-tag-remove[^>]*>/g) ?? [];

test('a server render prints a chip for each chosen option of an outside multiple select, in value order', () => {
	expect(chips(hostMarkup('acme-select', 'many'))).toEqual(['3', '1']);
});

test('a server render prints the chips of a disabled outside select with disabled remove buttons', () => {
	const disabled = renderControlFieldSsrHtml({ disabled: true });
	const buttons = removeButtons(hostMarkup('acme-select', 'many', disabled));

	expect(buttons).toHaveLength(2);
	for (const button of buttons) expect(button).toMatch(/\sdisabled[\s=>]/);
	for (const button of removeButtons(hostMarkup('acme-select', 'many'))) {
		expect(button).not.toMatch(/\sdisabled[\s=>]/);
	}
});

test('a server render prints the label of the chosen option in an outside combobox', () => {
	const input = /<input[^>]*data-combobox-input="true"[^>]*>/.exec(hostMarkup('acme-combobox', 'team'))?.[0];

	expect(input).toContain(' value="Three"');
});

test('a server render checks the chosen inputs of an outside radio and checkbox group', () => {
	expect(hostMarkup('acme-radio', 'channel')).toMatch(/<input[^>]*value="2"[^>]* checked/);
	expect(hostMarkup('acme-checks', 'topics').match(/<input[^>]* checked/g)).toHaveLength(2);
});

test('a server render prints the thumb of an outside slider', () => {
	expect(hostMarkup('acme-slider', 'volume')).toMatch(/aria-valuenow="4"/);
});

test('a server render holds none of the elements it printed, which no disconnection would ever release', () => {
	renderControlFieldSsrHtml();

	for (const tag of ['acme-select', 'acme-combobox', 'acme-radio', 'acme-checks', 'acme-slider']) {
		const definition = Reflect.get(
			customElements.get(tag)!,
			Symbol.for('@schema-engine/forms-radiant.controlField'),
		);
		expect(definition.connected.size, tag).toBe(0);
	}
});
