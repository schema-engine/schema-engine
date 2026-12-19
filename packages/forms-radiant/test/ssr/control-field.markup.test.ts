import { expect, test } from 'vitest';
import { renderControlFieldSsrHtml } from './render-control-field-ssr-html';

const html = renderControlFieldSsrHtml();

const hostMarkup = (tag: string, name: string) =>
	new RegExp(`<${tag}\\b[^>]*name="${name}"[\\s\\S]*?</${tag}>`).exec(html)?.[0] ?? '';

test('a server render prints the custom markup and the chosen option of an outside select', () => {
	const select = hostMarkup('acme-select', 'one');

	expect(select).toContain('class="acme-select"');
	expect(select).toContain('<rui-select');
	expect(select).toMatch(/data-select-value="true">Two<\/span>/);
});

test('a server render prints the chips of an outside multiple select', () => {
	const select = hostMarkup('acme-select', 'many');

	expect(select.match(/data-tag\b/g)?.length).toBeGreaterThanOrEqual(2);
	expect(select).toContain('Three');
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
