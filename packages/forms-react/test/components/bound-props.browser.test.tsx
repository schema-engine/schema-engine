import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import {
	BaseFieldSchema,
	BaseStaticSchema,
	createFormEngine,
	createFormRuntime,
	defineDerivation,
	defineInput,
	defineStatic,
	type DerivedResult,
} from '@schema-engine/forms';
import { fieldText, useFormField } from '@/hooks';
import { createBoundStore } from '@/components/internals/field-renderer';
import { FormRenderer } from '@/components/internals/form-renderer';
import { ArrayElementRegistration } from '@/components/schema-engine/forms/inputs/form-array-elements.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';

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

const readout = defineStatic({
	$type: 'readout',
	metadata: { name: 'Readout', category: 'content' },
	schema: z.extend(BaseStaticSchema, {
		$type: z.literal('readout'),
		text: z.optional(z.string()),
	}),
	bindable: ['text'],
	render: ({ text, derived, id }) => {
		const result: DerivedResult | undefined = derived.text;
		return (
			<output
				data-testid={id}
				data-status={result?.status ?? 'literal'}
				aria-busy={result?.status === 'pending' ? true : undefined}
			>
				{text ?? ''}
			</output>
		);
	},
});

/** An input whose `hint` is bound, to show that a bound input keeps its label, its value and its error. */
const hinted = defineInput({
	$type: 'hinted',
	metadata: { name: 'Hinted', category: 'input' },
	schema: z.extend(BaseFieldSchema, { $type: z.literal('hinted'), hint: z.optional(z.string()) }),
	bindable: ['hint'],
	value: () => z.string(),
	render: (config) => {
		const { defaultValue, error, fieldProps, focusProps, labelProps, errorProps } = useFormField(config);
		return (
			<div>
				<label {...labelProps}>{config.label}</label>
				<input {...fieldProps} {...focusProps} defaultValue={fieldText(defaultValue)} />
				<small data-testid="hint" data-status={config.derived.hint?.status ?? 'literal'}>
					{config.hint}
				</small>
				{errorProps && <p {...errorProps}>{error}</p>}
			</div>
		);
	},
});

const engine = createFormEngine({
	elements: [InputElementRegistration, ArrayElementRegistration, readout, hinted],
	derivations: [shout, echo, counted],
});

function renderForm(elements: unknown[]) {
	const config = engine.validateForm({
		id: `bound-${elements.length}`,
		validationMode: 'onBlur',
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
					{ $type: 'input', id: 'word', name: 'word', label: 'Word' },
					{ $type: 'input', id: 'toggle', name: 'toggle', label: 'Toggle' },
					...elements,
				],
			},
		],
	});
	asked.length = 0;
	releases.length = 0;
	render(<FormRenderer config={config} engine={engine} onSubmit={() => undefined} />);
}

describe('an element bound to a derivation', () => {
	test('shows idle without an answer, ready with one, and follows the field', async () => {
		renderForm([
			{ $type: 'readout', id: 'out', text: { $from: 'loud', path: 'loud' } },
			{ $type: 'readout', id: 'literal', text: 'as written' },
		]);
		await expect.element(screen.getByTestId('out')).toHaveAttribute('data-status', 'idle');
		await expect.element(screen.getByTestId('literal')).toHaveAttribute('data-status', 'literal');
		await userEvent.type(screen.getByLabelText('Word'), 'abc');
		await expect.element(screen.getByTestId('out')).toHaveTextContent('ABC');
		await expect.element(screen.getByTestId('out')).toHaveAttribute('data-status', 'ready');
		await userEvent.type(screen.getByLabelText('Word'), 'd');
		await expect.element(screen.getByTestId('out')).toHaveTextContent('ABCD');
		await expect.element(screen.getByTestId('literal')).toHaveTextContent('as written');
	});

	test('is error for a value its key refuses, which leaves the other element as it was', async () => {
		renderForm([
			{ $type: 'readout', id: 'bad', text: { $from: 'loud', path: 'length' } },
			{ $type: 'readout', id: 'good', text: { $from: 'loud', path: 'loud' } },
		]);
		await userEvent.type(screen.getByLabelText('Word'), 'abc');
		await expect.element(screen.getByTestId('bad')).toHaveAttribute('data-status', 'error');
		await expect.element(screen.getByTestId('good')).toHaveAttribute('data-status', 'ready');
	});

	test('is pending and busy while an asynchronous answer is on its way, then ready when it lands', async () => {
		renderForm([{ $type: 'readout', id: 'later', text: { $from: 'slow' } }]);
		await userEvent.type(screen.getByLabelText('Word'), 'hi');
		await expect.element(screen.getByTestId('later')).toHaveAttribute('data-status', 'pending');
		await expect.element(screen.getByTestId('later')).toHaveAttribute('aria-busy', 'true');
		await expect
			.poll(() => {
				releases.splice(0).forEach((release) => release());
				return screen.getByTestId('later').getAttribute('data-status');
			})
			.toBe('ready');
		await expect.element(screen.getByTestId('later')).toHaveAttribute('data-status', 'ready');
		await expect.element(screen.getByTestId('later')).toHaveTextContent('hi');
		await expect.element(screen.getByTestId('later')).not.toHaveAttribute('aria-busy');
	});
});

const hideWhenToggled = [{ $type: 'hide', field: '$.toggle', operator: 'equals', value: 'x' }];

describe('an element bound to a derivation that is hidden', () => {
	test('lets go of the request in flight and does not ask again while it stays hidden', async () => {
		renderForm([{ $type: 'readout', id: 'seen', text: { $from: 'count' }, constraints: hideWhenToggled }]);
		await userEvent.type(screen.getByLabelText('Word'), 'a');
		await expect.poll(() => asked.length).toBe(1);
		await userEvent.type(screen.getByLabelText('Toggle'), 'x');
		await expect.poll(() => asked[0]?.signal.aborted).toBe(true);
		releases.splice(0).forEach((release) => release());
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(asked).toHaveLength(1);
	});

	test('asks again once it takes part again', async () => {
		renderForm([{ $type: 'readout', id: 'seen', text: { $from: 'count' }, constraints: hideWhenToggled }]);
		await userEvent.type(screen.getByLabelText('Word'), 'a');
		await expect.poll(() => asked.length).toBe(1);
		await userEvent.type(screen.getByLabelText('Toggle'), 'x');
		await expect.poll(() => asked[0]?.signal.aborted).toBe(true);
		releases.splice(0).forEach((release) => release());
		await userEvent.clear(screen.getByLabelText('Toggle'));
		await expect.poll(() => asked.length).toBe(2);
		await expect.element(screen.getByTestId('seen')).toHaveAttribute('data-status', 'pending');
	});
});

describe('an input with a bound prop', () => {
	test('keeps its label, its value and its error, and shows the result it is bound to', async () => {
		renderForm([
			{
				$type: 'hinted',
				id: 'own',
				name: 'own',
				label: 'Own field',
				hint: { $from: 'loud', path: 'loud' },
				rules: [{ $type: 'required', message: 'Own is needed' }],
			},
		]);
		await expect.element(screen.getByTestId('hint')).toHaveAttribute('data-status', 'idle');
		await userEvent.type(screen.getByLabelText('Word'), 'abc');
		await expect.element(screen.getByTestId('hint')).toHaveTextContent('ABC');
		const own = screen.getByLabelText('Own field');
		await userEvent.type(own, 'x');
		await expect.element(own).toHaveValue('x');
		await userEvent.clear(own);
		await userEvent.tab();
		await expect.element(screen.getByText('Own is needed')).toBeVisible();
	});
});

describe('an element bound to a derivation in the rows of an array', () => {
	test('lets go of the request once the last row that reads it is removed, and does not ask again', async () => {
		renderForm([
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
		await userEvent.type(screen.getByLabelText('Word'), 'a');
		await expect.poll(() => asked.length).toBe(1);
		await userEvent.click(screen.getByLabelText('Remove item 1'));
		await userEvent.click(screen.getByLabelText('Remove item 1'));
		await expect.poll(() => asked[0]?.signal.aborted).toBe(true);
		releases.splice(0).forEach((release) => release());
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(asked).toHaveLength(1);
	});
});

describe('the store of a bound element', () => {
	function start(defaults: Record<string, unknown>) {
		const config = engine.validateForm({
			id: 'bound-store',
			derivations: [{ $type: 'counted', id: 'count', inputs: { word: 'word' } }],
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{ $type: 'input', id: 'word', name: 'word', label: 'Word' },
						{
							$type: 'arrayElements',
							id: 'rows',
							name: 'rows',
							label: 'Rows',
							elements: [{ $type: 'input', id: 'amount', name: 'amount', label: 'Amount' }],
						},
						{ $type: 'readout', id: 'out', text: { $from: 'count' } },
					],
				},
			],
		});
		const runtime = createFormRuntime({ engine, config, defaults, host: { focus: () => undefined } });
		runtime.mount();
		asked.length = 0;
		const element = config.steps[0]!.elements.find((candidate) => 'id' in candidate && candidate.id === 'out')!;
		return { runtime, element };
	}

	test('reads nothing at its first read when its element does not take part, and reads once it does', () => {
		const { runtime, element } = start({ word: 'a', rows: [{ amount: '1' }] });
		const store = createBoundStore(engine, runtime, element, 'rows.3.amount');
		const { derived } = store.getSnapshot() as { derived: { text?: DerivedResult } };
		expect(derived.text).toMatchObject({ status: 'idle' });
		expect(asked).toHaveLength(0);
		const shown = createBoundStore(engine, runtime, element, 'rows.0.amount');
		shown.getSnapshot();
		expect(asked).toHaveLength(1);
	});

	test('reads for an element whose id is digits only, which is no row', () => {
		const { runtime, element } = start({ word: 'a' });
		createBoundStore(engine, runtime, element, '2026').getSnapshot();
		expect(asked).toHaveLength(1);
	});
});

describe('a bound element', () => {
	const bad = (element: Record<string, unknown>) => () =>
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

	test('that has a name and no id, or an empty id, is refused: a name does not stand in for the id a host finds it by', () => {
		const named = { $type: 'hinted', name: 'own', label: 'Own', hint: { $from: 'loud', path: 'loud' } };
		expect(bad(named)).toThrow(/has no id/);
		expect(bad({ ...named, id: '' })).toThrow(/has no id/);
		expect(bad({ $type: 'readout', id: '', text: { $from: 'loud', path: 'loud' } })).toThrow(/has no id/);
	});
});
