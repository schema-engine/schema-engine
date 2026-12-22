import { expect, test } from 'vitest';
import * as z from 'zod/mini';
import { renderToString } from '@ecopages/jsx/server';
import { jsx } from '@ecopages/jsx/jsx-runtime';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { BaseFieldSchema, BaseStaticSchema, defineInput, defineStatic, createFormEngine } from '@schema-engine/forms';
import { FieldGroup } from '@/elements/field-group';
import {
	boundServerCases,
	boundServerForm,
	boundServerShout,
	boundServerSlow,
} from '../../../../test-utils/bound-props-server';
import { FormInstance } from '@/components/form-instance';
import { renderRegisteredElement } from '@/components/internals/render-registered-element';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

const readout = defineStatic({
	$type: 'readout',
	metadata: { name: 'Readout', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('readout'), text: z.optional(z.string()) }),
	bindable: ['text'],
	render: ({ text, derived, id }) => {
		const result = derived.text;
		return jsx('output', {
			'data-case': id,
			'data-status': result?.status ?? 'literal',
			'data-reason': result?.status === 'idle' ? result.reason : undefined,
			children: text ?? '',
		});
	},
});

const rich = defineStatic({
	$type: 'rich',
	metadata: { name: 'Rich', category: 'content' },
	schema: z.extend(BaseStaticSchema, {
		$type: z.literal('rich'),
		text: z.optional(z.string()),
		format: z.custom<(text: string) => string>((value) => typeof value === 'function'),
		unit: z.custom<Intl.NumberFormat>((value) => value instanceof Intl.NumberFormat),
		limit: z.number(),
	}),
	bindable: ['text'],
	render: ({ text, format, unit, limit }) =>
		jsx('output', {
			'data-case': 'rich',
			children: `${format(text ?? '')}|${unit.format(1234)}|${String(limit)}`,
		}),
});

const hinted = defineInput({
	$type: 'hinted',
	metadata: { name: 'Hinted', category: 'input' },
	schema: z.extend(BaseFieldSchema, {
		$type: z.literal('hinted'),
		hint: z.optional(z.string()),
		defaultValue: z.optional(z.string()),
	}),
	bindable: ['hint'],
	value: () => z.string(),
	render: (config) =>
		FieldGroup({
			config,
			children: jsx('input', {
				id: config.id,
				name: config.name,
				value: config.defaultValue,
				'data-rui-control': '',
			}),
		}),
});

const tagged = defineStatic({
	$type: 'tagged',
	metadata: { name: 'Tagged', category: 'content' },
	schema: z.extend(BaseStaticSchema, {
		$type: z.literal('tagged'),
		data: z.optional(z.record(z.string(), z.unknown())),
	}),
	bindable: ['data'],
	render: ({ data }) => jsx('output', { 'data-case': 'tagged', children: JSON.stringify(data ?? null) }),
});

const engine = createFormEngine({
	elements: [...schemaFormRegistrations, readout, rich, hinted, tagged],
	derivations: [boundServerShout, boundServerSlow],
});

function renderServer(document: Record<string, unknown>): string {
	const config = engine.validateForm(document);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormInstance({ config, engine }), { mode: 'hydrate' }),
	);
}

const outputOf = (html: string, id: string): string =>
	new RegExp(`<output[^>]*data-case="${id}"[^>]*>([^<]*)</output>`).exec(html)?.[0] ?? '';

test.each(boundServerCases)('the server prints the bound element $id as the other renderer does', (expected) => {
	const output = outputOf(renderServer(boundServerForm('bound-server')), expected.id);
	expect(output).toContain(`data-status="${expected.status}"`);
	expect(output).toContain(expected.reason === undefined ? 'data-status' : `data-reason="${expected.reason}"`);
	expect(output.endsWith(`>${expected.text}</output>`)).toBe(true);
});

test('the server prints a literal one as written, without a host', () => {
	const html = renderServer({
		id: 'bound-literal',
		steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'readout', id: 'literal', text: 'as written' }] }],
	});
	expect(html).toContain('as written');
	expect(html).toContain('data-status="literal"');
	expect(html).not.toContain('<se-live-element');
});

test('the server prints a prop a document cannot hold, a function and a class instance, and keeps the host', () => {
	const html = renderServer({
		id: 'bound-rich',
		derivations: [{ $type: 'shout', id: 'loud', inputs: { word: 'word' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'word', name: 'word', label: 'Word', defaultValue: 'abc' },
					{
						$type: 'rich',
						id: 'rich',
						text: { $from: 'loud' },
						format: (text: string) => `<${text}>`,
						unit: new Intl.NumberFormat('en-US'),
						limit: 12,
					},
				],
			},
		],
	});
	expect(html).toContain('&lt;ABC&gt;|1,234|12');
	expect(html).toContain('<se-live-element');
});

test('the server prints a bound input with its label, its own error and the result its key is bound to', () => {
	const config = engine.validateForm({
		id: 'bound-input',
		derivations: [{ $type: 'shout', id: 'loud', inputs: { word: 'word' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'word', name: 'word', label: 'Word', defaultValue: 'abc' },
					{ $type: 'hinted', id: 'own', name: 'own', label: 'Own field', defaultValue: { $from: 'loud' } },
				],
			},
		],
	});
	const html = withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormInstance({ config, engine, serverErrors: { own: { message: 'Own is wrong' } } }), {
			mode: 'hydrate',
		}),
	);
	expect(html).toContain('Own field');
	expect(html).toContain('Own is wrong');
	expect(html).toContain('value="ABC"');
});

test('the server prints a bound element that has no id without a host, since no host could find it again', () => {
	for (const identity of [{ name: 'out' }, { id: '' }, {}]) {
		const config = engine.validateElement({ $type: 'readout', ...identity, text: { $from: 'loud' } });
		const html = withRadiantServerCustomElementRenderBridge(() =>
			renderToString(renderRegisteredElement(config, engine), { mode: 'hydrate' }),
		);
		expect(html).not.toContain('se-live-element');
		expect(html).not.toContain('undefined');
		expect(html).toContain('<output');
	}
});

test('a bound hint does not drop the start value a caller gave a literal defaultValue', () => {
	const config = engine.validateForm({
		id: 'bound-literal-default',
		derivations: [{ $type: 'shout', id: 'loud', inputs: { word: 'word' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'word', name: 'word', label: 'Word', defaultValue: 'abc' },
					{
						$type: 'hinted',
						id: 'own',
						name: 'own',
						label: 'Own field',
						defaultValue: 'authored',
						hint: { $from: 'loud' },
					},
				],
			},
		],
	});
	const html = withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormInstance({ config, engine, defaultValues: { own: 'caller' } }), { mode: 'hydrate' }),
	);
	expect(html).toContain('value="caller"');
});

test('a literal that has a reference key and others is no reference, so its element has no host', () => {
	const html = renderServer({
		id: 'bound-look-alike',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ $type: 'tagged', id: 'alike', data: { $from: 'x', extra: 1 } }],
			},
		],
	});
	expect(html).not.toContain('<se-live-element');
});

test('the server prints a bound element in an array row with the results the form holds', () => {
	const html = renderServer({
		id: 'bound-row',
		derivations: [{ $type: 'shout', id: 'loud', inputs: { word: 'word' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'word', name: 'word', label: 'Word', defaultValue: 'abc' },
					{
						$type: 'arrayElements',
						id: 'rows',
						name: 'rows',
						label: 'Rows',
						defaultValue: [{ amount: '1' }],
						elements: [
							{ $type: 'input', id: 'amount', name: 'amount', label: 'Amount' },
							{ $type: 'readout', id: 'inrow', text: { $from: 'loud' } },
						],
					},
				],
			},
		],
	});
	const output = /<output[^>]*data-case="inrow_[^"]*"[^>]*>[^<]*<\/output>/.exec(html)?.[0] ?? '';
	expect(output).toContain('data-status="ready"');
	expect(output).toContain('>ABC</output>');
});

test('an engine with no derivations prints a bindable element as it is, with no host and no result', () => {
	const bare = createFormEngine({ elements: [...schemaFormRegistrations, readout] });
	const config = bare.validateForm({
		id: 'bound-bare',
		steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'readout', id: 'literal', text: 'as written' }] }],
	});
	const html = withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormInstance({ config, engine: bare }), { mode: 'hydrate' }),
	);
	expect(html).toContain('as written');
	expect(html).toContain('data-status="literal"');
	expect(html).not.toContain('se-live-element');
});

test('the server prints one host around a bound and constrained element', () => {
	const html = renderServer({
		id: 'bound-constrained',
		derivations: [{ $type: 'shout', id: 'loud', inputs: { word: 'word' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'word', name: 'word', label: 'Word', defaultValue: 'abc' },
					{
						$type: 'readout',
						id: 'out',
						text: { $from: 'loud' },
						constraints: [{ $type: 'hide', field: 'word', operator: 'equals', value: 'abc' }],
					},
				],
			},
		],
	});
	const hosts = html.match(/<se-(?:live-)?element[^>]*>/g) ?? [];
	expect(hosts).toHaveLength(1);
	expect(hosts[0]).toMatch(/^<se-live-element[^>]* hidden/);
	expect(hosts[0]).toContain('se-grid-contents');
});
