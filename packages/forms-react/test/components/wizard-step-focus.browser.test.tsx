import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormWizard } from '@/hooks/use-form-context';
import { schemaFormRecipeRegistrations } from '@/components/schema-engine/forms/recipes/registrations';
import '@/components/schema-engine/forms/recipes/recipes.css';

const engine = createFormEngine({
	elements: [InputElementRegistration],
	recipes: [...schemaFormRecipeRegistrations],
});

const config = engine.defineForm({
	id: 'wizard-focus',
	view: { $type: 'wizard' },
	steps: [
		{
			id: 'one',
			title: 'One',
			elements: [{ $type: 'input', id: 'name', name: 'name', label: 'Name', rules: [{ $type: 'required' }] }],
		},
		{ id: 'two', title: 'Two', elements: [] },
		{ id: 'three', title: 'Three', elements: [] },
	],
} as Parameters<typeof engine.defineForm>[0]);

function Jump({ to }: { to: string }) {
	const { goTo } = useFormWizard();
	return (
		<button type="button" onClick={() => void goTo(to)}>
			Jump
		</button>
	);
}

const step = (id: string) => document.querySelector<HTMLElement>(`[data-se-step="${id}"]`);

async function renderWizard(children?: React.ReactNode) {
	render(
		<FormRenderer config={config} engine={engine}>
			{children}
		</FormRenderer>,
	);
	await userEvent.type(screen.getByLabelText(/^Name/), 'Ada');
}

describe('a wizard step change keeps the keyboard user in the form', () => {
	test('focus stays off the page on first render and on a re-render', async () => {
		const { rerender } = render(<FormRenderer config={config} engine={engine} />);
		expect(document.activeElement).toBe(document.body);
		rerender(<FormRenderer config={config} engine={engine} className="again" />);
		expect(document.activeElement).toBe(document.body);
	});

	test('the step container is focusable only while it holds focus', async () => {
		await renderWizard();
		expect(step('one')?.hasAttribute('tabindex')).toBe(false);
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		await expect.poll(() => document.activeElement).toBe(step('two'));
		expect(step('two')?.getAttribute('tabindex')).toBe('-1');

		await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
		await expect.poll(() => document.activeElement).toBe(step('one'));
		expect(document.querySelectorAll('[data-se-step][tabindex]')).toHaveLength(1);
		expect(document.querySelectorAll('[data-se-step][role]')).toHaveLength(1);
	});

	test('Next by keyboard moves focus to the new step, down to the last step where Next becomes Submit', async () => {
		await renderWizard();
		screen.getByRole('button', { name: 'Next' }).focus();

		await userEvent.keyboard('{Enter}');
		await expect.poll(() => screen.queryByText('Step 2 of 3')).not.toBeNull();
		await expect.poll(() => document.activeElement).toBe(step('two'));
		expect(step('two')?.getAttribute('aria-label')).toBe('Two');
		expect(step('two')?.getAttribute('role')).toBe('group');

		screen.getByRole('button', { name: 'Next' }).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => screen.queryByRole('button', { name: 'Submit' })).not.toBeNull();
		await expect.poll(() => document.activeElement).toBe(step('three'));
	});

	test('Previous by keyboard moves focus to the step, also when Previous becomes disabled on the first step', async () => {
		await renderWizard();
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		await expect.poll(() => document.activeElement).toBe(step('two'));

		screen.getByRole('button', { name: 'Previous' }).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => screen.queryByText('Step 1 of 3')).not.toBeNull();
		expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
		await expect.poll(() => document.activeElement).toBe(step('one'));
	});

	test('a Next that fails validation focuses the first invalid field and stays on the step', async () => {
		render(<FormRenderer config={config} engine={engine} />);
		screen.getByRole('button', { name: 'Next' }).focus();
		await userEvent.keyboard('{Enter}');

		await expect.poll(() => document.activeElement).toBe(screen.getByLabelText(/^Name/));
		expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
	});

	test('a jump with goTo moves focus to the step it lands on', async () => {
		await renderWizard(<Jump to="one" />);
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		await expect.poll(() => document.activeElement).toBe(step('two'));
		screen.getByRole('button', { name: 'Jump' }).focus();
		await userEvent.keyboard('{Enter}');

		await expect.poll(() => document.activeElement).toBe(step('one'));
	});
});
