import { describe, expect, it } from 'vitest';
import { germanMessages } from './messages-fixture';
import { renderMessagesSsrHtml } from './render-messages-ssr-html';

describe('messages in the server markup', () => {
	const html = renderMessagesSsrHtml(germanMessages);

	it('names both chip lists', () => {
		expect(html.match(/data-label="Ausgewählte Optionen"/g)).toHaveLength(2);
	});

	it('names the buttons of the select and the combobox', () => {
		expect(html.match(/aria-label="Auswahl löschen"/g)).toHaveLength(2);
		expect(html).toContain('aria-label="Optionen anzeigen"');
		expect(html).toContain('aria-label="Vorschläge anzeigen"');
	});

	it('names each slot of a one-time code', () => {
		expect(html).toContain('aria-label="Zeichen 1 von 4"');
		expect(html).toContain('aria-label="Zeichen 4 von 4"');
	});

	it('writes them on the renderer, so the client hydrates with them alone', () => {
		expect(html).toMatch(/<se-form-renderer[^>]*\smessages="/);
	});

	it('keeps the default names without messages', () => {
		const plain = renderMessagesSsrHtml();

		expect(plain).not.toContain('data-label="Ausgewählte Optionen"');
		expect(plain.match(/aria-label="Clear selection"/g)).toHaveLength(2);
		expect(plain).toContain('aria-label="Show options"');
		expect(plain).toContain('aria-label="Show suggestions"');
		expect(plain).toContain('aria-label="Character 1 of 4"');
		expect(plain).not.toMatch(/<se-form-renderer[^>]*\smessages=/);
	});
});
