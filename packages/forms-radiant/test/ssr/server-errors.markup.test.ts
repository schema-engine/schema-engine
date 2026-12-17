import { expect, test } from 'vitest';
import { refusedErrors, renderServerErrorsHtml } from './render-server-errors-ssr-html';

/** The markup of the field whose control is named `name`. */
function fieldMarkup(html: string, name: string): string {
	const fields = html.match(/<se-field\b[\s\S]*?<\/se-field>/g) ?? [];
	return fields.find((field) => new RegExp(`<input[^>]*name="${name.replaceAll('.', '\\.')}"`).test(field)) ?? '';
}

const controlOf = (field: string) => /<input[^>]*>/.exec(field)?.[0] ?? '';
const errorRegionOf = (field: string) => /<p[^>]*data-rui-field-error[^>]*>([^<]*)<\/p>/.exec(field);

test('a server render with an error prints it in its field error region and marks the control invalid', () => {
	const email = fieldMarkup(renderServerErrorsHtml(refusedErrors), 'email');

	const region = errorRegionOf(email);
	expect(region?.[1]).toBe('That email is taken');
	expect(region?.[0]).not.toMatch(/\shidden/);
	expect(controlOf(email)).toContain('aria-invalid="true"');
	expect(controlOf(email)).toContain('value="ada@example.com"');
});

test('an error in a row is printed in that row field', () => {
	const phone = fieldMarkup(renderServerErrorsHtml(refusedErrors), 'contacts.0.phone');

	expect(errorRegionOf(phone)?.[1]).toBe('Not a phone number');
	expect(controlOf(phone)).toContain('aria-invalid="true"');
});

test('a field without an error, and a render without errors, print no error', () => {
	const withErrors = renderServerErrorsHtml(refusedErrors);
	const without = renderServerErrorsHtml();

	expect(errorRegionOf(fieldMarkup(withErrors, 'name'))?.[1] ?? '').toBe('');
	expect(controlOf(fieldMarkup(withErrors, 'name'))).not.toContain('aria-invalid="true"');
	expect(without).not.toContain('aria-invalid="true"');
	expect(without).not.toContain('That email is taken');
	expect(without).not.toMatch(/<se-field[^>]*\serror=/);
	expect(without).not.toMatch(/<se-form-instance[^>]*\sserver-errors=/);
});

test('an authored field error is not marked for removal during hydration', () => {
	const email = fieldMarkup(renderServerErrorsHtml(refusedErrors, 'Authored error'), 'email');
	expect(errorRegionOf(email)?.[1]).toBe('Authored error');
	expect(controlOf(email)).toContain('aria-invalid="true"');
	expect(email).not.toContain('data-se-server-error');
});
