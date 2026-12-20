import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import {
	BaseFieldSchema,
	BaseStaticSchema,
	createFormEngine,
	defineDerivation,
	defineInput,
	defineStatic,
	type DerivedResult,
} from '@schema-engine/forms';
import { fieldText, useFormField } from '@/hooks';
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
	derivations: [shout, echo],
});

function renderForm(elements: unknown[]) {
	const config = engine.validateForm({
		id: `bound-${elements.length}`,
		validationMode: 'onBlur',
		derivations: [
			{ $type: 'shout', id: 'loud', inputs: { word: 'word' } },
			{ $type: 'slow-echo', id: 'slow', inputs: { word: 'word' } },
		],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ $type: 'input', id: 'word', name: 'word', label: 'Word' }, ...elements],
			},
		],
	});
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
