import '@ecopages/radiant/server/install-ssr-runtime';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { defineControlField } from '@schema-engine/forms-radiant/primitives';

afterEach(() => vi.unstubAllGlobals());

const define = (tag: `${string}-${string}`) => () => defineControlField(tag, { control: 'radio', render: () => null });

describe('the tag a control field takes, on a server, whose registry accepts any name', () => {
	test.each(['se-not-loaded-yet', 'rui-mine'] as const)('has no reserved prefix: %s', (tag) => {
		expect(define(tag)).toThrow(`'${tag}' starts with a reserved prefix`);
		expect(customElements.get(tag)).toBeUndefined();
	});

	test.each([
		'acme-bad]',
		'acme-Field',
		'Acme-field',
		'1-field',
		'acme field-one',
		'acme-v1.2',
		'font-face',
	] as const)('is a custom element name a field can select: %s', (tag) => {
		expect(define(tag)).toThrow(`'${tag}' is not a custom element name`);
		expect(customElements.get(tag)).toBeUndefined();
	});

	test.each(['acme-a', 'a-', 'acme_radio-2', 'acme-caf\u00e9'] as const)('may be any other name: %s', (tag) => {
		expect(define(tag)).not.toThrow();
	});

	test('may be taken again for the same control, also by a copy of the package loaded afresh', async () => {
		define('acme-reloaded')();

		expect(define('acme-reloaded')).not.toThrow();

		vi.resetModules();
		const again = await import('@schema-engine/forms-radiant/primitives');
		expect(again.defineControlField).not.toBe(defineControlField);
		expect(() => again.defineControlField('acme-reloaded', { control: 'radio', render: () => null })).not.toThrow();
		expect(() => again.defineControlField('acme-reloaded', { control: 'slider', render: () => null })).toThrow(
			/'acme-reloaded'.*'radio'.*'slider'/,
		);
	});

	test('names the tag and the boot import where there is no custom element registry', () => {
		vi.stubGlobal('customElements', undefined);

		expect(define('acme-unbooted')).toThrow(/'acme-unbooted'.*@ecopages\/radiant\/server\/install-ssr-runtime/);
	});
});
