import { Profiler } from 'react';
import { render } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { useFormContext } from '@/hooks';
import { MaskedInputElementRegistration } from '@/components/schema-engine/forms/inputs/form-masked-input.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

const engine = createFormEngine({ elements: [MaskedInputElementRegistration, SubmitButtonElementRegistration] });

/** More commits than a form this size makes for anything a test does: past it, the form renders in a loop. */
const COMMIT_BOUND = 200;

/** Sets the form's value from code, as an application does. */
function Fill({ value }: { value: string }) {
	const { setValue, reset } = useFormContext();
	return (
		<>
			<button type="button" onClick={() => setValue('expiry', value)}>
				Fill
			</button>
			<button type="button" onClick={() => reset()}>
				Clear
			</button>
		</>
	);
}

/**
 * Renders a masked input and a submit button, and counts the commits of the form.
 *
 * @remarks A render loop never yields to the test, so the count throws past {@link COMMIT_BOUND} and breaks the loop: the test fails on its own instead of hanging.
 */
function renderForm(element: Record<string, unknown> = {}) {
	const config = engine.validateForm({
		id: 'pay',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'masked-input', id: 'expiry', name: 'expiry', label: 'Expiry', mask: '00/00', ...element },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});
	const onSubmit = vi.fn();
	const counted = { commits: 0 };
	const count = () => {
		counted.commits += 1;
		if (counted.commits > COMMIT_BOUND)
			throw new Error(`The form committed ${counted.commits} times: it renders in a loop.`);
	};
	render(
		<Profiler id="form" onRender={count}>
			<FormRenderer engine={engine} config={config} onSubmit={onSubmit}>
				<Fill value="1234" />
			</FormRenderer>
		</Profiler>,
	);
	return { onSubmit, counted, input: page.getByRole('textbox', { name: /^Expiry/ }) };
}

test('a required masked input renders without looping, and an empty one refuses the submit at its field, which keeps focus', async () => {
	const { input, onSubmit, counted } = renderForm({ rules: [{ $type: 'required', message: 'Required' }] });
	expect(counted.commits).toBeLessThan(COMMIT_BOUND);
	await expect.element(input).toBeInTheDocument();

	await userEvent.click(page.getByRole('button', { name: 'Send' }));

	await expect.element(input).toHaveAttribute('aria-invalid', 'true');
	await expect.element(page.getByText('Required')).toBeVisible();
	await expect.element(input).toHaveFocus();
	expect(onSubmit).not.toHaveBeenCalled();
	expect(counted.commits).toBeLessThan(COMMIT_BOUND);
});

test('a value set from code shows through the mask, and a reset clears it, without a submit', async () => {
	const { input } = renderForm();

	await userEvent.click(page.getByRole('button', { name: 'Fill' }));
	await expect.element(input).toHaveValue('12/34');

	await userEvent.click(page.getByRole('button', { name: 'Clear' }));
	await expect.element(input).toHaveValue('');
});

test('an invalid submit keeps the input, its focus and what the user typed', async () => {
	const { input } = renderForm();

	await userEvent.type(input, '12');
	await userEvent.click(page.getByRole('button', { name: 'Send' }));

	await expect.element(input).toHaveFocus();
	await expect.element(input).toHaveValue('12/');
	await userEvent.type(input, '34');
	await expect.element(input).toHaveValue('12/34');
});
