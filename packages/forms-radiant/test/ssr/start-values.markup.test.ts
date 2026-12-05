import { expect, test } from 'vitest';
import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormInstance } from '@/components/form-instance';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

const plan = (defaultValue: string) => ({
	$type: 'select',
	id: 'plan',
	name: 'plan',
	defaultValue,
	options: [
		{ value: 'a', label: 'A' },
		{ value: 'b', label: 'B', disabled: true },
	],
});

function renderServer(elements: unknown[]): string {
	const config = engine.validateForm({ id: 'plans', steps: [{ id: 'main', title: 'Main', elements }] });
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormInstance({ config, engine }), { mode: 'hydrate' }),
	);
}

function hydrationOf(html: string): { values: Record<string, unknown>; rowIds: Record<string, string[]> } {
	const payload = /\shydration="([^"]*)"/.exec(html)?.[1] ?? '';
	return JSON.parse(payload.replaceAll('&quot;', '"'));
}

const shownValue = (html: string) => /data-select-value="true">([^<]*)</.exec(html)?.[1];

test('the server render shows a select default the runtime keeps', () => {
	const html = renderServer([plan('a')]);

	expect(hydrationOf(html).values).toEqual({ plan: 'a' });
	expect(shownValue(html)).toBe('A');
	expect(html).toContain('aria-selected="true"');
});

test('the server render starts from the values the runtime checks', () => {
	const html = renderServer([plan('b')]);

	expect(hydrationOf(html).values).not.toHaveProperty('plan');
	expect(shownValue(html) ?? '').toBe('');
	expect(html).not.toContain('aria-selected="true"');
});

test('the server render seeds no row from a refused child default', () => {
	const html = renderServer([
		{ $type: 'arrayElements', id: 'plans', name: 'plans', minItems: 1, elements: [plan('b')] },
	]);

	const { values, rowIds } = hydrationOf(html);
	expect(values).not.toHaveProperty('plans');
	expect(rowIds.plans ?? []).toEqual([]);
	expect(html).not.toContain('se-form-array__item');
});
