import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import type { FormIssueFormatter } from '@schema-engine/forms/state-container';
import { NumberElementRegistration } from '@/components/schema-engine/forms/inputs/form-number.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

const engine = createFormEngine({ elements: [NumberElementRegistration, SubmitButtonElementRegistration] });

const formatIssue: FormIssueFormatter = (issue) =>
	issue.type === 'step' ? `Use steps of ${String(issue.params?.step)}` : '';

test('a typed number off its step grid gets a field issue the formatter words, before any submission', async () => {
	const config = engine.validateForm({
		id: 'number-form',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'number', id: 'qty', name: 'qty', label: 'Quantity', min: 0, step: 1 },
					{ $type: 'submit', id: 'submit', name: 'go', label: 'Submit' },
				],
			},
		],
	});
	render(<FormRenderer config={config} engine={engine} formatIssue={formatIssue} />);

	await userEvent.type(screen.getByRole('textbox', { name: /Quantity/ }), '2.5');
	await userEvent.click(screen.getByRole('button', { name: /submit/i }));

	expect(await screen.findByText('Use steps of 1')).toBeTruthy();
});
