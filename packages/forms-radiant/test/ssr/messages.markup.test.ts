import { describe, expect, it } from 'vitest';
import { germanMessages } from './messages-fixture';
import { renderMessagesSsrHtml } from './render-messages-ssr-html';
import { renderRequiredGroupSsrHtml, renderRequiredTextSsrHtml } from './render-required-text-ssr-html';

/** The hidden words the markup says its required groups are required with. */
const requiredWordsOf = (html: string) =>
	[...html.matchAll(/data-rui-required-description hidden>([^<]*)</g)].map(([, text]) => text);

/** The markup without the comments that mark where a hydrated text starts and ends. */
const textOf = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '');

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

	it('names the lists of options and the remove buttons of the printed chips', () => {
		expect(html).toMatch(/role="listbox"[^>]*aria-label="Optionen"|aria-label="Optionen"[^>]*role="listbox"/);
		expect(html).toMatch(/role="listbox"[^>]*aria-label="Vorschläge"|aria-label="Vorschläge"[^>]*role="listbox"/);
		expect(html).toContain('aria-label="Sales entfernen"');
		expect(html).toContain('aria-label="News entfernen"');
		expect(html.match(/data-remove-label="\{label\} entfernen"/g)).toHaveLength(2);
	});

	it('names each slot of a one-time code', () => {
		expect(html).toContain('aria-label="Zeichen 1 von 4"');
		expect(html).toContain('aria-label="Zeichen 4 von 4"');
	});

	it('renders each number input in its own host and names its steppers, in an array row too', () => {
		expect(html.match(/<se-number[\s>]/g)).toHaveLength(2);
		expect(html.match(/\saria-label="Erhöhen"/g)).toHaveLength(2);
		expect(html.match(/\saria-label="Verringern"/g)).toHaveLength(2);
		expect(html.match(/increment-aria-label="Erhöhen"/g)).toHaveLength(2);
		expect(html.match(/decrement-aria-label="Verringern"/g)).toHaveLength(2);
	});

	it('words the hidden text of a required group', () => {
		expect(requiredWordsOf(html)).toEqual([germanMessages.required]);
	});

	it('keeps a requiredText passed to FormField over the messages, and outside a renderer', () => {
		expect(requiredWordsOf(renderRequiredTextSsrHtml(germanMessages))).toEqual(['Pflicht']);
		expect(requiredWordsOf(renderRequiredGroupSsrHtml('Pflicht'))).toEqual(['Pflicht']);
		expect(requiredWordsOf(renderRequiredGroupSsrHtml())).toEqual(['Required']);
	});

	it('words the empty result of a combobox and the prompts of a drop zone', () => {
		expect(html).toContain('>Keine Treffer.<');
		expect(html).toContain('>Datei hochladen<');
		expect(html).toContain('>Dateien hochladen<');
		expect(html.match(/>Ziehen oder klicken, um hochzuladen</g)).toHaveLength(3);
	});

	it('words what a drop zone accepts, with the sizes and lists of the locale', () => {
		const text = textOf(html);

		expect(text).toContain('>weniger als 512,00 B.<');
		expect(text).toContain('>Akzeptiert image/png und application/pdf zwischen 1,00 kB und 2,00 MB.<');
		expect(text).toContain('>mindestens 1,50 kB.<');
	});

	it('writes them on the renderer, so the client hydrates with them alone', () => {
		expect(html).toMatch(/<se-form-renderer[^>]*\smessages="/);
	});

	it('keeps the default names without messages', () => {
		const plain = renderMessagesSsrHtml();

		expect(requiredWordsOf(plain)).toEqual(['Required']);

		expect(plain).not.toContain('data-label="Ausgewählte Optionen"');
		expect(plain.match(/aria-label="Clear selection"/g)).toHaveLength(2);
		expect(plain).toContain('aria-label="Show options"');
		expect(plain).not.toContain('data-remove-label=');
		expect(plain).toContain('aria-label="Show suggestions"');
		expect(plain).toContain('aria-label="Character 1 of 4"');
		expect(plain.match(/\saria-label="Increment"/g)).toHaveLength(2);
		expect(plain.match(/\saria-label="Decrement"/g)).toHaveLength(2);
		expect(plain).not.toContain('increment-aria-label="E');
		expect(plain).toContain('>No results found.<');
		expect(plain).toContain('>Upload a file<');
		expect(plain).toContain('>Upload files<');
		expect(plain).toContain('>Drag and drop or click to upload<');
		expect(textOf(plain)).toContain('>less than 512.00B.<');
		expect(textOf(plain)).toContain('>Accepts image/png and application/pdf between 1.00kB and 2.00MB.<');
		expect(textOf(plain)).toContain('>at least 1.50kB.<');
		expect(plain).not.toMatch(/<se-form-renderer[^>]*\smessages=/);
	});
});
