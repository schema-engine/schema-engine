import { useEffect } from 'react';
import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, defineInput, BaseFieldSchema } from '@schema-engine/forms';
import { useFormContext, useFormField } from '@/hooks';
import { FormRenderer } from '@/components/internals/form-renderer';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';

const CountSchema = z.extend(BaseFieldSchema, { $type: z.literal('count') });

/** A control that declares a number and writes the text of a native input: the broken contract the runtime reports. */
function CountField(config: z.output<typeof CountSchema>) {
	const { fieldProps, labelProps } = useFormField(config);
	return (
		<div>
			<label {...labelProps}>{config.label}</label>
			<input {...fieldProps} />
		</div>
	);
}

const count = defineInput({
	$type: 'count',
	schema: CountSchema,
	metadata: { name: 'Count', category: 'input' },
	value: () => z.number(),
	render: CountField,
});

const engine = createFormEngine({ elements: [count, SubmitButtonElementRegistration] });
const config = engine.validateForm({
	id: 'broken',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'count', id: 'count', name: 'count', label: 'Count' },
				{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
			],
		},
	],
});

let failures: unknown;
function Probe() {
	const { formState } = useFormContext();
	const { failures: current } = formState.submission;
	useEffect(() => {
		failures = current;
	});
	return null;
}

test('a control that writes a value its declaration rejects makes its field invalid, and onSubmit is not called', async () => {
	const onSubmit = vi.fn();
	render(
		<FormRenderer engine={engine} config={config} onSubmit={onSubmit}>
			<Probe />
		</FormRenderer>,
	);
	const input = screen.getByRole('textbox', { name: 'Count' });

	await userEvent.type(input, '3');
	await userEvent.click(screen.getByRole('button', { name: 'Send' }));

	await expect.element(input).toHaveAttribute('aria-invalid', 'true');
	expect(failures).toEqual([]);
	expect(onSubmit).not.toHaveBeenCalled();
});
