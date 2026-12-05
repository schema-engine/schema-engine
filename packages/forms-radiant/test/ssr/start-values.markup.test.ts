import { expect, test } from 'vitest';
import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormInstance } from '@/components/form-instance';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

const plan = {
	$type: 'select',
	id: 'plan',
	name: 'plan',
	defaultValue: 'b',
	options: [
		{ value: 'a', label: 'A' },
		{ value: 'b', label: 'B', disabled: true },
	],
};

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

test('the server render starts from the values the runtime checks', () => {
	const html = renderServer([plan]);

	expect(hydrationOf(html).values).not.toHaveProperty('plan');
	const controls = html.match(/<(se-field|se-select|rui-select)\b[^>]*>/g) ?? [];
	expect(controls).toHaveLength(3);
	for (const tag of controls) expect(tag).not.toMatch(/(value|data-default-value)="(&quot;)?b(&quot;)?"/);
});

test('the server render seeds no row from a refused child default', () => {
	const html = renderServer([{ $type: 'arrayElements', id: 'plans', name: 'plans', minItems: 1, elements: [plan] }]);

	const { values, rowIds } = hydrationOf(html);
	expect(values).not.toHaveProperty('plans');
	expect(rowIds.plans ?? []).toEqual([]);
	expect(html).not.toContain('name="plans.0.plan"');
});
