import { describe, expect, test } from 'vitest';
import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormInstance } from '@/components/form-instance';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

function renderServer(elements: unknown[], defaultValues?: Record<string, unknown>): string {
	const config = engine.validateForm({ id: 'controls', steps: [{ id: 'main', title: 'Main', elements }] });
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormInstance({ config, engine, defaultValues }), { mode: 'hydrate' }),
	);
}

const inputTag = (html: string, name: string, type = 'input') =>
	new RegExp(`<${type}\\b[^>]*\\bname="${name}"[^>]*>`).exec(html)?.[0];

const isChecked = (html: string, name: string) => /\schecked(?:=|\s|>)/.test(inputTag(html, name) ?? '');

const textareaText = (html: string, name: string) =>
	new RegExp(`<textarea\\b[^>]*\\bname="${name}"[^>]*>([^<]*)</textarea>`).exec(html)?.[1];

const slotTags = (html: string) => html.match(/<input\b[^>]*data-ref="slot"[^>]*>/g) ?? [];

const otpSlots = (html: string) =>
	[...html.matchAll(/<input\b[^>]*data-ref="slot"[^>]*>/g)].map(([tag]) => /\svalue="([^"]*)"/.exec(tag)?.[1] ?? '');

describe.each(['checkbox', 'switch'])('a %s', ($type) => {
	const field = (defaultValue?: unknown) => ({
		$type,
		id: 'on',
		name: 'on',
		...(defaultValue === undefined ? {} : { defaultValue }),
	});

	test('prints checked for a start value of true', () => {
		expect(isChecked(renderServer([field(true)]), 'on')).toBe(true);
	});

	test('prints checked for a true in the renderer defaultValues', () => {
		expect(isChecked(renderServer([field()], { on: true }), 'on')).toBe(true);
	});

	test('prints checked from defaultValues over a config default of false', () => {
		expect(isChecked(renderServer([field(false)], { on: true }), 'on')).toBe(true);
	});

	test('prints unchecked for false, no default, or defaultValues of false over a config true', () => {
		expect(isChecked(renderServer([field(false)]), 'on')).toBe(false);
		expect(isChecked(renderServer([field()]), 'on')).toBe(false);
		expect(isChecked(renderServer([field(true)], { on: false }), 'on')).toBe(false);
	});

	test('prints unchecked for a start value that is not a boolean', () => {
		expect(isChecked(renderServer([field()], { on: 'yes' }), 'on')).toBe(false);
	});
});

const textareaField = (defaultValue?: unknown) => ({
	$type: 'textarea',
	id: 'notes',
	name: 'notes',
	...(defaultValue === undefined ? {} : { defaultValue }),
});

describe('a textarea', () => {
	test('prints its start value as its text', () => {
		expect(textareaText(renderServer([textareaField('Hello <b>')]), 'notes')).toBe('Hello &lt;b&gt;');
	});

	test('prints the start value of the renderer defaultValues over the config default', () => {
		expect(textareaText(renderServer([textareaField('own')], { notes: 'Typed' }), 'notes')).toBe('Typed');
	});

	test('prints nothing without a start value or for one that is not a string', () => {
		expect(textareaText(renderServer([textareaField()]), 'notes')).toBe('');
		expect(textareaText(renderServer([textareaField()], { notes: 7 }), 'notes')).toBe('');
	});
});

const otpField = (defaultValue?: unknown, extra: object = {}) => ({
	$type: 'input-otp',
	id: 'code',
	name: 'code',
	...(defaultValue === undefined ? {} : { defaultValue }),
	...extra,
});

describe('an OTP', () => {
	test('prints one character per slot', () => {
		expect(otpSlots(renderServer([otpField('987654')]))).toEqual(['9', '8', '7', '6', '5', '4']);
	});

	test('prints the start value of the renderer defaultValues over the config default', () => {
		expect(otpSlots(renderServer([otpField('111111')], { code: '246810' }))).toEqual([
			'2',
			'4',
			'6',
			'8',
			'1',
			'0',
		]);
	});

	test('prints a shorter code from the first slot', () => {
		expect(otpSlots(renderServer([otpField('12')]))).toEqual(['1', '2', '', '', '', '']);
	});

	test('prints empty slots without a start value or for one that is not a string', () => {
		expect(otpSlots(renderServer([otpField()]))).toEqual(['', '', '', '', '', '']);
		expect(otpSlots(renderServer([otpField()], { code: 5 }))).toEqual(['', '', '', '', '', '']);
	});

	test('prints no value attribute for an empty slot', () => {
		expect(slotTags(renderServer([otpField()])).some((tag) => /\svalue=/.test(tag))).toBe(false);
		expect(slotTags(renderServer([otpField('12')])).map((tag) => /\svalue=/.test(tag))).toEqual([
			true,
			true,
			false,
			false,
			false,
			false,
		]);
	});

	test('prints letters when the alphabet allows them', () => {
		expect(otpSlots(renderServer([otpField('12ab34', { allowedCharacters: 'alphanumeric' })]))).toEqual([
			'1',
			'2',
			'a',
			'b',
			'3',
			'4',
		]);
	});

	test('prints nothing for a code its alphabet or length refuses', () => {
		expect(otpSlots(renderServer([otpField('12ab34')]))).toEqual(['', '', '', '', '', '']);
		expect(otpSlots(renderServer([otpField('1234567')]))).toEqual(['', '', '', '', '', '']);
	});
});

test('a textarea prints a start value that opens with a line break with the one break its parser drops', () => {
	const html = renderServer([{ $type: 'textarea', id: 'notes', name: 'notes', defaultValue: '\nfirst' }]);

	expect(textareaText(html, 'notes')).toBe('\n\nfirst');
});
