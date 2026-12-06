import { render } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import type { FormIssueFormatter } from '@schema-engine/forms/state-container';
import { MaskedInputElementRegistration } from '@/components/schema-engine/forms/inputs/form-masked-input.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

const engine = createFormEngine({ elements: [MaskedInputElementRegistration, SubmitButtonElementRegistration] });

/** A host's catalog entry for the value schema's issue, which carries no message of its own to win over it. */
const formatIssue: FormIssueFormatter = (issue) =>
	issue.type === 'valueMismatch' ? `Vollständig ausfüllen: ${String(issue.params?.mask)}` : '';
const MESSAGE = 'Vollständig ausfüllen: 00/00';

function renderForm(validationMode: 'onBlur' | 'onSubmit') {
	const config = engine.validateForm({
		id: 'pay',
		validationMode,
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'masked-input', id: 'expiry', name: 'expiry', label: 'Expiry', mask: '00/00' },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});
	const onSubmit = vi.fn();
	render(<FormRenderer engine={engine} config={config} onSubmit={onSubmit} formatIssue={formatIssue} />);
	return { onSubmit, input: page.getByRole('textbox', { name: 'Expiry' }) };
}

test("a half-filled masked input shows the formatter's text for the contract error and aria-invalid once it is left", async () => {
	const { input } = renderForm('onBlur');

	await userEvent.type(input, '12');
	await userEvent.tab();

	await expect.element(input).toHaveAttribute('aria-invalid', 'true');
	await expect.element(page.getByText(MESSAGE)).toBeVisible();
});

test('a half-filled masked input blocks the submit at its field, which takes focus', async () => {
	const { input, onSubmit } = renderForm('onSubmit');

	await userEvent.type(input, '12');
	await userEvent.click(page.getByRole('button', { name: 'Send' }));

	await expect.element(input).toHaveAttribute('aria-invalid', 'true');
	await expect.element(page.getByText(MESSAGE)).toBeVisible();
	await expect.element(input).toHaveFocus();
	expect(onSubmit).not.toHaveBeenCalled();

	await userEvent.type(input, '34');
	await userEvent.click(page.getByRole('button', { name: 'Send' }));

	await expect.poll(() => onSubmit.mock.calls[0]?.[0]).toEqual({ expiry: '12/34' });
	await expect.element(input).toHaveAttribute('aria-invalid', 'false');
});
