import { describe, expect, test } from 'vitest';
import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormInstance } from '@/components/form-instance';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

function renderServer(element: Record<string, unknown>): string {
	const config = engine.validateForm({
		id: 'keys',
		steps: [{ id: 'main', title: 'Main', elements: [{ id: 'field', name: 'field', ...element }] }],
	});
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormInstance({ config, engine }), { mode: 'hydrate' }),
	);
}

/** The opening tags of the native text controls in the markup. */
const textControls = (html: string) =>
	html.match(/<(input|textarea)\b[^>]*>/g)?.filter((tag) => !/type="hidden"/.test(tag)) ?? [];

describe('readOnly', () => {
	test.each([
		['input', {}],
		['textarea', {}],
		['number', {}],
		['masked-input', { mask: '00-00' }],
		['input-otp', { length: 4 }],
	])('makes every text control of %s read-only', ($type, extra) => {
		const editable = textControls(renderServer({ $type, ...extra }));
		const readOnly = textControls(renderServer({ $type, ...extra, readOnly: true }));

		expect(editable.length).toBeGreaterThan(0);
		expect(editable.every((tag) => !/\sreadonly\b/.test(tag))).toBe(true);
		expect(readOnly).toHaveLength(editable.length);
		expect(readOnly.every((tag) => /\sreadonly\b/.test(tag))).toBe(true);
	});

	test('makes a slider read-only', () => {
		expect(renderServer({ $type: 'slider' })).not.toMatch(/aria-readonly="true"/);
		expect(renderServer({ $type: 'slider', readOnly: true })).toMatch(/aria-readonly="true"/);
	});
});

/** The `inputmode` of each slot of a two-slot code. */
const otpModes = (extra: Record<string, unknown>) =>
	textControls(renderServer({ $type: 'input-otp', length: 2, ...extra })).map(
		(tag) => /inputmode="(\w+)"/.exec(tag)?.[1],
	);

describe('the allowedCharacters of input-otp', () => {
	test('asks for a numeric keyboard by default and for text when letters are allowed', () => {
		expect(otpModes({})).toEqual(['numeric', 'numeric']);
		expect(otpModes({ allowedCharacters: 'alphanumeric' })).toEqual(['text', 'text']);
	});
});
