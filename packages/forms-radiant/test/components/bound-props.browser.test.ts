import { afterEach, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createRoot } from '@ecopages/jsx/client';
import { jsx } from '@ecopages/jsx/jsx-runtime';
import {
	BaseFieldSchema,
	BaseStaticSchema,
	defineDerivation,
	defineInput,
	defineStatic,
	type DerivedResult,
} from '@schema-engine/forms';
import { FieldSetConfigSchema } from '@schema-engine/forms/default-elements';
import { FieldGroup } from '@/elements/field-group';
import { FieldSetRegistration } from '@/elements/inputs/form-fieldset.registration';
import { resolveFormEngine } from '@/contexts/resolve-form-engine';
import { SeBoundElement } from '@/components/internals/bound-element';
import { BOUND_ELEMENT_TAG } from '@/components/internals/bound-props';
import type { FormInstanceElement } from '@/components/form-instance.script';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

afterEach(() => document.body.replaceChildren());

const shout = defineDerivation({
	$type: 'shout',
	metadata: { name: 'Shout' },
	schema: z.strictObject({}),
	input: z.strictObject({ word: z.string().check(z.minLength(1)) }),
	output: z.strictObject({ loud: z.string(), length: z.number() }),
	derive: ({ inputs }) => ({ loud: inputs.word.toUpperCase(), length: inputs.word.length }),
});

const releases: Array<() => void> = [];
const echo = defineDerivation({
	$type: 'slow-echo',
	metadata: { name: 'Slow echo' },
	schema: z.strictObject({}),
	input: z.strictObject({ word: z.string().check(z.minLength(1)) }),
	output: z.string(),
	async: true,
	derive: ({ inputs }) =>
		new Promise<string>((resolve) => {
			releases.push(() => resolve(inputs.word));
		}),
});

const asked: Array<{ signal: AbortSignal }> = [];
const counted = defineDerivation({
	$type: 'counted',
	metadata: { name: 'Counted' },
	schema: z.strictObject({}),
	input: z.strictObject({ word: z.string().check(z.minLength(1)) }),
	output: z.string(),
	async: true,
	derive: ({ inputs, signal }) =>
		new Promise<string>((resolve) => {
			asked.push({ signal });
			releases.push(() => resolve(inputs.word));
		}),
});

/** An element whose props hold what JSON cannot: a function, a class instance and a bigint. */
const rich = defineStatic({
	$type: 'rich',
	metadata: { name: 'Rich', category: 'content' },
	schema: z.extend(BaseStaticSchema, {
		$type: z.literal('rich'),
		text: z.optional(z.string()),
		format: z.custom<(text: string) => string>((value) => typeof value === 'function'),
		unit: z.custom<Intl.NumberFormat>((value) => value instanceof Intl.NumberFormat),
		limit: z.bigint(),
	}),
	bindable: ['text'],
	render: ({ text, format, unit, limit, id }) =>
		jsx('output', {
			'data-testid': id,
			children: `${format(text ?? '')}|${unit.format(1234)}|${limit.toString()}`,
		}),
});

const readout = defineStatic({
	$type: 'readout',
	metadata: { name: 'Readout', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('readout'), text: z.optional(z.string()) }),
	bindable: ['text'],
	render: ({ text, derived, id }) => {
		const result: DerivedResult | undefined = derived.text;
		return jsx('output', {
			'data-testid': id,
			'data-status': result?.status ?? 'literal',
			'data-theme': resolveFormEngine()?.getLayout().id ?? 'none',
			'aria-busy': result?.status === 'pending' ? 'true' : undefined,
			children: text ?? '',
		});
	},
});

/** An input whose `hint` is bound, to show that a bound input keeps its label, its value and its error. */
const hinted = defineInput({
	$type: 'hinted',
	metadata: { name: 'Hinted', category: 'input' },
	schema: z.extend(BaseFieldSchema, { $type: z.literal('hinted'), hint: z.optional(z.string()) }),
	bindable: ['hint'],
	value: () => z.string(),
	render: (config) =>
		FieldGroup({
			config,
			children: [
				jsx('input', { id: config.id, name: config.name, 'data-rui-control': '' }),
				jsx('small', {
					'data-testid': 'hint',
					'data-status': config.derived.hint?.status ?? 'literal',
					children: config.hint,
				}),
			],
		}),
});

/** A fieldset whose legend is bound, to show that its children, which need the engine that owns the render, survive the host's render. */
const boundFieldSet = {
	...FieldSetRegistration,
	$type: 'boundFieldSet',
	schema: z.extend(FieldSetConfigSchema, { $type: z.literal('boundFieldSet') }),
	bindable: ['legend'],
} as const;

const whisper = defineDerivation({
	$type: 'whisper',
	metadata: { name: 'Whisper' },
	schema: z.strictObject({}),
	input: z.strictObject({ word: z.string().check(z.minLength(1)) }),
	output: z.string(),
	derive: ({ inputs }) => inputs.word.toLowerCase(),
});

const engine = createRadiantFormEngine({
	elements: [...schemaFormRegistrations, readout, hinted, rich, boundFieldSet],
	layout: { grid: { breakpoints: { md: '60rem' } } },
	derivations: [shout, echo, counted, whisper],
});

function renderForm(elements: unknown[], start: { word?: string; toggle?: string } = {}) {
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({
		id: `bound-${elements.length}`,
		derivations: [
			{ $type: 'shout', id: 'loud', inputs: { word: 'word' } },
			{ $type: 'slow-echo', id: 'slow', inputs: { word: 'word' } },
			{ $type: 'counted', id: 'count', inputs: { word: 'word' } },
		],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'word', name: 'word', label: 'Word', defaultValue: start.word },
					{ $type: 'input', id: 'toggle', name: 'toggle', label: 'Toggle', defaultValue: start.toggle },
					...elements,
				],
			},
		],
	});
	createRoot(host).render(FormRenderer({ config, engine }));
	const out = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`);
	asked.length = 0;
	releases.length = 0;
	const type = async (text: string, name = 'word') => {
		await customElements.whenDefined(BOUND_ELEMENT_TAG);
		await expect.poll(() => host.querySelector(`input[name="${name}"]`)).not.toBeNull();
		const input = host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
		input.value = text;
		input.dispatchEvent(new Event('input', { bubbles: true }));
	};
	return { out, type, host };
}

test('the host of a bound element is defined where the form is', () => {
	expect(customElements.getName(SeBoundElement)).toBe(BOUND_ELEMENT_TAG);
});

test('an element bound to a derivation is idle, then ready, and follows the field', async () => {
	const { out, type } = renderForm([
		{ $type: 'readout', id: 'out', text: { $from: 'loud', path: 'loud' } },
		{ $type: 'readout', id: 'literal', text: 'as written' },
	]);
	await expect.poll(() => out('out')?.dataset.status).toBe('idle');
	expect(out('literal')?.dataset.status).toBe('literal');
	await type('abc');
	await expect.poll(() => out('out')?.textContent).toBe('ABC');
	expect(out('out')?.dataset.status).toBe('ready');
	await type('abcd');
	await expect.poll(() => out('out')?.textContent).toBe('ABCD');
	expect(out('literal')?.textContent).toBe('as written');
});

test('a value its key refuses is error for that element only', async () => {
	const { out, type } = renderForm([
		{ $type: 'readout', id: 'bad', text: { $from: 'loud', path: 'length' } },
		{ $type: 'readout', id: 'good', text: { $from: 'loud', path: 'loud' } },
	]);
	await type('abc');
	await expect.poll(() => out('bad')?.dataset.status).toBe('error');
	expect(out('good')?.dataset.status).toBe('ready');
});

test('an asynchronous answer is pending and busy while it is on its way, then ready when it lands', async () => {
	const { out, type } = renderForm([{ $type: 'readout', id: 'later', text: { $from: 'slow' } }]);
	await type('hi');
	await expect.poll(() => out('later')?.dataset.status).toBe('pending');
	expect(out('later')?.getAttribute('aria-busy')).toBe('true');
	await expect
		.poll(() => {
			releases.splice(0).forEach((release) => release());
			return out('later')?.dataset.status;
		})
		.toBe('ready');
	expect(out('later')?.textContent).toBe('hi');
	expect(out('later')?.hasAttribute('aria-busy')).toBe(false);
});

const hideWhenToggled = [{ $type: 'hide', field: '$.toggle', operator: 'equals', value: 'x' }];

test('an element that is hidden lets go of its request and does not ask again while it stays hidden', async () => {
	const { type } = renderForm([
		{ $type: 'readout', id: 'seen', text: { $from: 'count' }, constraints: hideWhenToggled },
	]);
	await type('a');
	await expect.poll(() => asked.length).toBe(1);
	await type('x', 'toggle');
	await expect.poll(() => asked[0]?.signal.aborted).toBe(true);
	releases.splice(0).forEach((release) => release());
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(asked).toHaveLength(1);
});

test('an element that is shown again asks again', async () => {
	const { out, type } = renderForm([
		{ $type: 'readout', id: 'seen', text: { $from: 'count' }, constraints: hideWhenToggled },
	]);
	await type('a');
	await expect.poll(() => asked.length).toBe(1);
	await type('x', 'toggle');
	await expect.poll(() => asked[0]?.signal.aborted).toBe(true);
	releases.splice(0).forEach((release) => release());
	await type('', 'toggle');
	await expect.poll(() => asked.length).toBe(2);
	await expect.poll(() => out('seen')?.dataset.status).toBe('pending');
});

test('an input with a bound prop keeps its label and shows the result it is bound to', async () => {
	const { host, type } = renderForm([
		{ $type: 'hinted', id: 'own', name: 'own', label: 'Own field', hint: { $from: 'loud', path: 'loud' } },
	]);
	await expect.poll(() => host.querySelector('[data-testid="hint"]')?.getAttribute('data-status')).toBe('idle');
	await type('abc');
	await expect.poll(() => host.querySelector('[data-testid="hint"]')?.textContent).toBe('ABC');
	expect(host.querySelector('label[for="own"]')?.textContent).toContain('Own field');
	await type('typed', 'own');
	expect(host.querySelector<HTMLInputElement>('input[name="own"]')?.value).toBe('typed');
});

test('an element whose props hold a function, a class instance and a bigint is rendered again with them', async () => {
	const { out, type } = renderForm([
		{
			$type: 'rich',
			id: 'rich',
			text: { $from: 'loud', path: 'loud' },
			format: (text: string) => `<${text}>`,
			unit: new Intl.NumberFormat('en-US'),
			limit: 12n,
		},
	]);
	await expect.poll(() => out('rich')?.textContent).toBe('<>|1,234|12');
	await type('abc');
	await expect.poll(() => out('rich')?.textContent).toBe('<ABC>|1,234|12');
});

test('an element bound in the rows of an array lets go of the request once the last row that reads it is removed', async () => {
	const { host, type } = renderForm([
		{
			$type: 'arrayElements',
			id: 'rows',
			name: 'rows',
			label: 'Rows',
			defaultValue: [{ amount: '1' }, { amount: '2' }],
			elements: [
				{ $type: 'input', id: 'amount', name: 'amount', label: 'Amount' },
				{ $type: 'readout', id: 'inrow', text: { $from: 'count' } },
			],
		},
	]);
	await type('a');
	await expect.poll(() => asked.length).toBe(1);
	for (let removed = 0; removed < 2; removed += 1) {
		host.querySelector<HTMLButtonElement>('button[aria-label="Remove item 1"]')?.click();
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
	await expect.poll(() => asked[0]?.signal.aborted).toBe(true);
	releases.splice(0).forEach((release) => release());
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(asked).toHaveLength(1);
});

test("an element the host renders again keeps the engine that owns it, so its theme is the form's", async () => {
	const { out, type } = renderForm([{ $type: 'readout', id: 'out', text: { $from: 'loud', path: 'loud' } }]);
	await expect.poll(() => out('out')?.dataset.theme).toBe(engine.getLayout().id);
	await type('abc');
	await expect.poll(() => out('out')?.textContent).toBe('ABC');
	expect(out('out')?.dataset.theme).toBe(engine.getLayout().id);
});

test('a bound fieldset renders its children again after the host takes over', async () => {
	const { host, type } = renderForm([
		{
			$type: 'boundFieldSet',
			id: 'group',
			name: 'group',
			legend: { $from: 'loud', path: 'loud' },
			elements: [{ $type: 'input', id: 'inner', name: 'inner', label: 'Inner' }],
		},
	]);
	await type('abc');
	await expect.poll(() => host.querySelector('legend')?.textContent).toBe('ABC');
	expect(host.querySelector('input[name="group.inner"]')).not.toBeNull();
});

test('a bound element with no id is refused, a name does not stand in for it', () => {
	const bad = (element: Record<string, unknown>) =>
		engine.validateForm({
			id: 'bound-no-id',
			derivations: [{ $type: 'shout', id: 'loud', inputs: { word: 'word' } }],
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [{ $type: 'input', id: 'word', name: 'word', label: 'Word' }, element],
				},
			],
		});
	expect(() => bad({ $type: 'hinted', name: 'own', label: 'Own', hint: { $from: 'loud', path: 'loud' } })).toThrow(
		/id/i,
	);
	expect(() => bad({ $type: 'readout', id: '', text: { $from: 'loud', path: 'loud' } })).toThrow(/id/i);
});

test('a host that is new while its element is hidden asks for nothing, as one that was there when it hid', async () => {
	const { host, type } = renderForm([
		{ $type: 'readout', id: 'seen', text: { $from: 'count' }, constraints: hideWhenToggled },
	]);
	await type('x', 'toggle');
	await type('a');
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(asked).toHaveLength(0);
	const stale = host.querySelector(BOUND_ELEMENT_TAG)!;
	stale.after(stale.cloneNode(true));
	await new Promise((resolve) => setTimeout(resolve, 100));
	expect(asked).toHaveLength(0);
});

test('a host that is new after the visitor typed renders the answer of what they typed, not the markup it was given', async () => {
	const { host, out, type } = renderForm([{ $type: 'readout', id: 'out', text: { $from: 'loud', path: 'loud' } }]);
	await type('first');
	await expect.poll(() => out('out')?.textContent).toBe('FIRST');
	const stale = host.querySelector(BOUND_ELEMENT_TAG)!;
	await type('second');
	const copy = stale.cloneNode(true) as HTMLElement;
	copy.querySelector('output')!.textContent = 'STALE';
	stale.after(copy);
	await expect.poll(() => copy.querySelector('output')?.textContent).toBe('SECOND');
});

test('a host that outlives its runtime reads its element from the config of the new one', async () => {
	const { host, out, type } = renderForm([{ $type: 'readout', id: 'out', text: { $from: 'loud', path: 'loud' } }]);
	await type('Abc');
	await expect.poll(() => out('out')?.textContent).toBe('ABC');
	const instance = host.querySelector<FormInstanceElement>('se-form-instance')!;
	instance.config = engine.validateForm({
		id: 'bound-rebound',
		derivations: [{ $type: 'whisper', id: 'quiet', inputs: { word: 'word' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'word', name: 'word', label: 'Word' },
					{ $type: 'readout', id: 'out', text: { $from: 'quiet' } },
				],
			},
		],
	});
	await expect.poll(() => out('out')?.textContent).toBe('abc');
});
