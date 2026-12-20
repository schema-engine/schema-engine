import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import {
	BaseFieldSchema,
	createFormEngine,
	defineDerivation,
	defineInput,
	type DerivedResult,
	type FormValues,
} from '@schema-engine/forms';
import { fieldText, useFormContext, useFormField, useFormRuntime } from '@/hooks';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { NumberElementRegistration } from '@/components/schema-engine/forms/inputs/form-number.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';

const yearsLeft = defineDerivation({
	$type: 'years-left',
	metadata: { name: 'Years left' },
	schema: z.strictObject({}),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	derive: ({ inputs }) => Math.max(0, 65 - inputs.age),
});

const releases: Array<() => void> = [];
const nickname = defineDerivation({
	$type: 'nickname',
	metadata: { name: 'Nickname' },
	schema: z.strictObject({}),
	input: z.strictObject({ name: z.string().check(z.minLength(1)) }),
	output: z.string(),
	async: true,
	derive: ({ inputs }) =>
		new Promise<string>((resolve) => {
			releases.push(() => resolve(inputs.name.slice(0, 3)));
		}),
});

/** A widget that says what became of its bound default, which the form holds as its value. */
const suggested = defineInput({
	$type: 'suggested',
	metadata: { name: 'Suggested', category: 'input' },
	schema: z.extend(BaseFieldSchema, { $type: z.literal('suggested') }),
	value: () => z.string(),
	render: (config) => {
		const { defaultValue, fieldProps, focusProps, labelProps } = useFormField(config);
		const { derived } = config as typeof config & { derived?: { defaultValue?: DerivedResult } };
		return (
			<div>
				<label {...labelProps}>{config.label}</label>
				<input {...fieldProps} {...focusProps} defaultValue={fieldText(defaultValue)} />
				<small data-testid="suggestion">{derived?.defaultValue?.status ?? 'none'}</small>
			</div>
		);
	},
});

const slowYears = defineDerivation({
	$type: 'slow-years',
	metadata: { name: 'Slow years' },
	schema: z.strictObject({}),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	async: true,
	derive: ({ inputs }) =>
		new Promise<number>((resolve) => {
			releases.push(() => resolve(65 - inputs.age));
		}),
});

const engine = createFormEngine({
	elements: [InputElementRegistration, NumberElementRegistration, SubmitButtonElementRegistration, suggested],
	derivations: [yearsLeft, nickname, slowYears],
});

let formNumber = 0;

function Reset() {
	const runtime = useFormRuntime();
	return (
		<button type="button" onClick={() => runtime.container.reset()}>
			Reset
		</button>
	);
}

/** Loads a stored record whose years the user had written by hand. */
function LoadRecord() {
	const { reset } = useFormContext();
	return (
		<button type="button" onClick={() => reset({ age: 40, years: 7 }, { owned: ['years'] })}>
			Load
		</button>
	);
}

function renderForm(elements: unknown[], defaults?: Record<string, unknown>) {
	formNumber += 1;
	releases.length = 0;
	const config = engine.validateForm({
		id: `bound-default-${formNumber}`,
		derivations: [
			{ $type: 'years-left', id: 'years', inputs: { age: 'age' } },
			{ $type: 'nickname', id: 'nick', inputs: { name: 'name' } },
			{ $type: 'slow-years', id: 'slow', inputs: { age: 'age' } },
		],
		steps: [{ id: 'main', title: 'Main', elements }],
	});
	const submitted: FormValues[] = [];
	const view = render(
		<FormRenderer
			config={config}
			engine={engine}
			defaultValues={defaults}
			onSubmit={(values) => void submitted.push(values)}
		>
			<Reset />
			<LoadRecord />
		</FormRenderer>,
	);
	return { ...view, submitted };
}

const age = { $type: 'number', id: 'age', name: 'age', label: 'Age' };
const years = { $type: 'number', id: 'years', name: 'years', label: 'Years left', defaultValue: { $from: 'years' } };
const submit = { $type: 'submit', id: 'send', label: 'Send' };

describe('a field whose default a derivation answers', () => {
	test('shows the answer until the user edits it, and reset brings the latest one back', async () => {
		renderForm([age, years, submit]);
		const field = () => screen.getByLabelText('Years left') as HTMLInputElement;
		await expect.element(field()).toHaveValue('');
		await userEvent.type(screen.getByLabelText('Age'), '40');
		await expect.element(field()).toHaveValue('25');
		await userEvent.clear(field());
		await userEvent.type(field(), '7');
		await userEvent.clear(screen.getByLabelText('Age'));
		await userEvent.type(screen.getByLabelText('Age'), '50');
		await expect.element(field()).toHaveValue('7');
		await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
		await userEvent.type(screen.getByLabelText('Age'), '30');
		await expect.element(field()).toHaveValue('35');
	});

	test('keeps the hand-edited field of a stored record loaded with its owned list', async () => {
		renderForm([age, years, submit]);
		const field = () => screen.getByLabelText('Years left') as HTMLInputElement;
		await userEvent.click(screen.getByRole('button', { name: 'Load' }));
		await expect.element(field()).toHaveValue('7');
		await userEvent.clear(screen.getByLabelText('Age'));
		await userEvent.type(screen.getByLabelText('Age'), '50');
		await expect.element(field()).toHaveValue('7');
	});

	test('follows a read-only field, and submits it', async () => {
		const { submitted } = renderForm([age, { ...years, readOnly: true }, submit], { age: 40 });
		await expect.element(screen.getByLabelText('Years left')).toHaveValue('25');
		await userEvent.type(screen.getByLabelText('Years left'), '9', { skipClick: false });
		await expect.element(screen.getByLabelText('Years left')).toHaveValue('25');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await expect.poll(() => submitted).toEqual([{ age: 40, years: 25 }]);
	});

	test('takes an asynchronous answer in a text control, and a submit waits for it', async () => {
		const { submitted } = renderForm([
			{ $type: 'input', id: 'name', name: 'name', label: 'Name' },
			{ $type: 'input', id: 'nick', name: 'nick', label: 'Nickname', defaultValue: { $from: 'nick' } },
			submit,
		]);
		await userEvent.type(screen.getByLabelText('Name'), 'Augusta');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(submitted).toEqual([]);
		await expect
			.poll(() => {
				releases.splice(0).forEach((release) => release());
				return submitted;
			})
			.toEqual([{ name: 'Augusta', nick: 'Aug' }]);
		await expect.element(screen.getByLabelText('Nickname')).toHaveValue('Aug');
	});

	test('does not overwrite what the user typed while the answer was on its way, and tells the widget its status', async () => {
		renderForm([
			{ $type: 'input', id: 'name', name: 'name', label: 'Name' },
			{ $type: 'suggested', id: 'nick', name: 'nick', label: 'Nickname', defaultValue: { $from: 'nick' } },
		]);
		await userEvent.type(screen.getByLabelText('Name'), 'Augusta');
		await expect.element(screen.getByTestId('suggestion')).toHaveTextContent('pending');
		await userEvent.type(screen.getByLabelText('Nickname'), 'Gus');
		await expect
			.poll(() => {
				releases.splice(0).forEach((release) => release());
				return screen.getByTestId('suggestion').textContent;
			})
			.toBe('ready');
		await expect.element(screen.getByLabelText('Nickname')).toHaveValue('Gus');
		await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
		await expect.element(screen.getByLabelText('Nickname')).toHaveValue('');
	});

	test('does not overwrite a number the user is typing when the answer arrives', async () => {
		renderForm([age, { ...years, defaultValue: { $from: 'slow' } }], { age: 40 });
		await expect.poll(() => releases.length).toBeGreaterThan(0);
		await userEvent.type(screen.getByLabelText('Years left'), '7');
		releases.splice(0).forEach((release) => release());
		await new Promise((resolve) => setTimeout(resolve, 100));
		await expect.element(screen.getByLabelText('Years left')).toHaveValue('7');
		await userEvent.tab();
		await expect.element(screen.getByLabelText('Years left')).toHaveValue('7');
		await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
		await expect.element(screen.getByLabelText('Years left')).toHaveValue('25');
	});

	test('keeps a read-only field on the latest answer, whatever the user types into it', async () => {
		const { submitted } = renderForm([age, { ...years, readOnly: true }, submit]);
		const field = () => screen.getByLabelText('Years left');
		await userEvent.type(screen.getByLabelText('Age'), '40');
		await expect.element(field()).toHaveValue('25');
		await expect.element(field()).toHaveAttribute('readonly');
		await userEvent.type(field(), '9');
		await userEvent.tab();
		await expect.element(field()).toHaveValue('25');
		await userEvent.clear(screen.getByLabelText('Age'));
		await expect.element(field()).toHaveValue('');
		await userEvent.type(screen.getByLabelText('Age'), '50');
		await expect.element(field()).toHaveValue('15');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await expect.poll(() => submitted).toEqual([{ age: 50, years: 15 }]);
	});
});
