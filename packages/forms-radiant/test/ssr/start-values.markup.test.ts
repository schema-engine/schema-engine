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

function renderServer(elements: unknown[], defaultValues?: Record<string, unknown>): string {
	const config = engine.validateForm({ id: 'plans', steps: [{ id: 'main', title: 'Main', elements }] });
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormInstance({ config, engine, defaultValues }), { mode: 'hydrate' }),
	);
}

function hydrationOf(html: string): { values: Record<string, unknown>; rowIds: Record<string, string[]> } {
	const payload = /\shydration="([^"]*)"/.exec(html)?.[1] ?? '';
	return JSON.parse(payload.replaceAll('&quot;', '"'));
}

const shownValue = (html: string) => /data-select-value="true">([^<]*)</.exec(html)?.[1];

const inputValue = (html: string, name: string) =>
	new RegExp(`<input[^>]*name="${name.replaceAll('.', '\\.')}"[^>]*>`)
		.exec(html)?.[0]
		.match(/\svalue="([^"]*)"/)?.[1];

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

test('the server render keeps a row whose child default is refused, with no value in it', () => {
	const html = renderServer([
		{ $type: 'arrayElements', id: 'plans', name: 'plans', minItems: 1, elements: [plan('b')] },
	]);

	const { values, rowIds } = hydrationOf(html);
	expect(values).toEqual({ plans: [''] });
	expect(rowIds.plans).toHaveLength(1);
	expect(html).toContain('se-form-array__item');
	expect(shownValue(html) ?? '').toBe('');
});

test('the server render starts a field whose defaultValues entry is refused from its config default', () => {
	const html = renderServer([plan('a')], { plan: 'b' });

	expect(hydrationOf(html).values).toEqual({ plan: 'a' });
	expect(shownValue(html)).toBe('A');
});

test('a list whose defaultValues entry is refused starts from its config rows, minItems of them', () => {
	const html = renderServer(
		[{ $type: 'arrayElements', id: 'plans', name: 'plans', minItems: 1, elements: [plan('a')] }],
		{ plans: ['b'] },
	);

	const { values, rowIds } = hydrationOf(html);
	expect(values).toEqual({ plans: ['a'] });
	expect(rowIds.plans).toHaveLength(1);
});

test('the server render shows the first of two config defaults of one field, as the runtime starts with', () => {
	const html = renderServer([plan('a'), { ...plan('b'), id: 'again' }]);

	expect(hydrationOf(html).values).toEqual({ plan: 'a' });
	expect(shownValue(html)).toBe('A');
});

test('the server render starts from a snapshot of what a visitor typed, rows they added included, and hands it to the client', () => {
	const config = engine.validateForm({
		id: 'notes',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'title', name: 'title' },
					{
						$type: 'arrayElements',
						id: 'notes',
						name: 'notes',
						elements: [{ $type: 'input', id: 'text', name: 'text' }],
					},
				],
			},
		],
	});
	const snapshot = {
		values: { title: 'Typed', notes: ['first', 'added'] },
		rowIds: { notes: ['row-first', 'row-added'] },
	};
	const html = withRadiantServerCustomElementRenderBridge(() =>
		renderToString(
			FormInstance({ config, engine, defaultValues: { title: 'Start', notes: ['first'] }, snapshot }),
			{ mode: 'hydrate' },
		),
	);

	expect(hydrationOf(html)).toEqual(snapshot);
	expect([...html.matchAll(/<input[^>]*\svalue="([^"]*)"/g)].map(([, value]) => value)).toEqual([
		'Typed',
		'first',
		'added',
	]);
	expect(html).toContain('data-se-row-id="row-added"');
});

test('a field inside a group renders the start value the client starts from, not its config default', () => {
	const html = renderServer(
		[
			{
				$type: 'fieldSet',
				id: 'address',
				name: 'address',
				elements: [{ $type: 'input', id: 'street', name: 'street', defaultValue: 'own' }],
			},
		],
		{ address: { street: 'Typed' } },
	);

	expect(hydrationOf(html).values).toEqual({ address: { street: 'Typed' } });
	expect(inputValue(html, 'address.street')).toBe('Typed');
});

test('a list inside a group renders the rows of its start values', () => {
	const html = renderServer(
		[
			{
				$type: 'fieldSet',
				id: 'team',
				name: 'team',
				elements: [
					{
						$type: 'arrayElements',
						id: 'members',
						name: 'members',
						defaultValue: [{ name: 'own' }],
						elements: [
							{ $type: 'input', id: 'name', name: 'name' },
							{ $type: 'input', id: 'role', name: 'role' },
						],
					},
				],
			},
		],
		{ team: { members: [{ name: 'Typed' }, { name: 'Second' }] } },
	);

	expect(hydrationOf(html).rowIds['team.members']).toHaveLength(2);
	expect(inputValue(html, 'team.members.0.name')).toBe('Typed');
	expect(inputValue(html, 'team.members.1.name')).toBe('Second');
});
