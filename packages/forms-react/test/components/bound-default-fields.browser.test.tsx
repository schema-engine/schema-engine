import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, defineDerivation, type FormRuntime, type FormValues } from '@schema-engine/forms';
import { useFormRuntime } from '@/hooks';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

const releases: Array<() => void> = [];

/** A derivation that answers the entry of `values` that `age` picks, when the test lets it. */
const later = <T extends z.ZodMiniType>($type: string, output: T) =>
	defineDerivation({
		$type,
		metadata: { name: $type },
		schema: z.strictObject({ values: z.array(output) }),
		input: z.strictObject({ age: z.number() }),
		output,
		async: true,
		derive: ({ config, inputs }) =>
			new Promise<z.output<T>>((resolve) => {
				releases.push(() => resolve((config as { values: z.output<T>[] }).values[inputs.age]!));
			}),
	});

const engine = createFormEngine({
	elements: schemaFormRegistrations,
	derivations: [
		later('later-text', z.string()),
		later('later-number', z.number()),
		later('later-flag', z.boolean()),
		later('later-list', z.array(z.string())),
		later('later-range', z.strictObject({ from: z.string(), to: z.string() })),
	],
});

const options = [
	{ value: 'a', label: 'Alpha' },
	{ value: 'b', label: 'Beta' },
];

const fields: Array<[string, Record<string, unknown>, string, unknown, unknown]> = [
	['input', {}, 'later-text', 'Ada', 'Grace'],
	['textarea', {}, 'later-text', 'Ada', 'Grace'],
	['number', {}, 'later-number', 25, 0],
	['slider', { min: 0, max: 100 }, 'later-number', 25, 70],
	['masked-input', { mask: '00-00' }, 'later-text', '12-34', '56-78'],
	['input-otp', { length: 4 }, 'later-text', '1234', '5678'],
	['select', { options }, 'later-text', 'b', 'a'],
	['select', { options, multiple: true }, 'later-list', ['b'], ['a', 'b']],
	['combobox', { options }, 'later-text', 'b', 'a'],
	['radio', { options }, 'later-text', 'b', 'a'],
	['checkbox', {}, 'later-flag', true, false],
	['switch', {}, 'later-flag', true, false],
	['checkbox-group', { options }, 'later-list', ['b'], ['a']],
	['date', {}, 'later-text', '2026-01-02', '2026-03-04'],
	[
		'date-range',
		{},
		'later-range',
		{ from: '2026-01-02', to: '2026-01-05' },
		{ from: '2026-03-04', to: '2026-03-06' },
	],
	['phone-input', {}, 'later-text', '+31612345678', '+4915112345678'],
];

let formNumber = 0;

describe.each(fields)('a %s field with a bound default %j', ($type, props, derivation, first, second) => {
	test('takes each late answer without counting as edited, and submits the last', async () => {
		formNumber += 1;
		releases.length = 0;
		const config = engine.validateForm({
			id: `bound-default-field-${formNumber}`,
			derivations: [{ $type: derivation, id: 'answer', values: [first, second], inputs: { age: 'age' } }],
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{ $type: 'number', id: 'age', name: 'age', label: 'Age', defaultValue: 0 },
						{
							$type,
							id: 'field',
							name: 'field',
							label: 'Field',
							...props,
							defaultValue: { $from: 'answer' },
						},
						{ $type: 'submit', id: 'send', label: 'Send' },
					],
				},
			],
		});
		const submitted: FormValues[] = [];
		let runtime!: FormRuntime;
		function Probe() {
			runtime = useFormRuntime();
			return null;
		}
		render(
			<FormRenderer config={config} engine={engine} onSubmit={(values) => void submitted.push(values)}>
				<Probe />
			</FormRenderer>,
		);
		const snapshot = () => runtime.container.getSnapshot();
		const answers = async (answer: unknown) => {
			await waitFor(() => expect(releases.length).toBeGreaterThan(0));
			await new Promise((resolve) => setTimeout(resolve, 100));
			expect(snapshot().dirty.field).toBeUndefined();
			releases.splice(0).forEach((release) => release());
			await waitFor(() => expect(snapshot().values.field).toEqual(answer));
			await new Promise((resolve) => setTimeout(resolve, 100));
			expect(snapshot().values.field).toEqual(answer);
			expect(snapshot().dirty.field).toBeUndefined();
		};
		await answers(first);
		runtime.container.setValue('age', 1);
		await answers(second);
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await waitFor(() => expect(submitted).toEqual([{ age: 1, field: second }]));
		expect(snapshot().dirty.field).toBeUndefined();
	});
});
