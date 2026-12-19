import { render, screen } from '@testing-library/react';
import { useEffect } from 'react';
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

	test('the step container is a focusable, labelled group only while it holds focus', async () => {
		await renderWizard();
		expect(step('one')?.hasAttribute('tabindex')).toBe(false);
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		await expect.poll(() => document.activeElement).toBe(step('two'));
		expect(step('two')?.getAttribute('tabindex')).toBe('-1');
		expect(step('two')?.style.outline).toBe('none');

		step('two')?.blur();
		expect(step('two')?.hasAttribute('tabindex')).toBe(false);
		expect(step('two')?.hasAttribute('role')).toBe(false);
		expect(step('two')?.hasAttribute('aria-label')).toBe(false);
		expect(step('two')?.style.outline).toBe('');
	});

	test('a window that loses focus does not end the step focus', async () => {
		await renderWizard();
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		await expect.poll(() => document.activeElement).toBe(step('two'));

		step('two')?.dispatchEvent(new FocusEvent('blur'));
		expect(step('two')?.getAttribute('tabindex')).toBe('-1');
		expect(step('two')?.getAttribute('role')).toBe('group');
	});

	test('focus held outside the form is left alone when app code moves the wizard', async () => {
		const wizard: { next?: () => Promise<unknown> } = {};
		function Capture() {
			const { next } = useFormWizard();
			useEffect(() => {
				wizard.next = next;
			}, [next]);
			return null;
		}
		render(
			<>
				<FormRenderer config={config} engine={engine}>
					<Capture />
				</FormRenderer>
				<input aria-label="Elsewhere" />
			</>,
		);
		await userEvent.type(screen.getByLabelText(/^Name/), 'Ada');
		const elsewhere = screen.getByLabelText('Elsewhere');
		elsewhere.focus();

		await wizard.next?.();
		await expect.poll(() => screen.queryByText('Step 2 of 3')).not.toBeNull();
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		expect(document.activeElement).toBe(elsewhere);
	});

	test('an empty title is named by its position', async () => {
		const untitled = engine.defineForm({
			id: 'untitled',
			view: { $type: 'wizard' },
			steps: [
				{ id: 'one', title: 'One', elements: [] },
				{ id: 'two', title: '', elements: [] },
			],
		} as Parameters<typeof engine.defineForm>[0]);
		render(<FormRenderer config={untitled} engine={engine} />);
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));

		await expect.poll(() => document.activeElement).toBe(step('two'));
		expect(step('two')?.getAttribute('aria-label')).toBe('Step 2');
	});

	test('a tall step that opens above the viewport is scrolled into view', async () => {
		const tall = engine.defineForm({
			id: 'tall',
			view: { $type: 'wizard' },
			steps: [
				{ id: 'one', title: 'One', className: 'tall-step', elements: [] },
				{ id: 'two', title: 'Two', className: 'tall-step', elements: [] },
			],
		} as Parameters<typeof engine.defineForm>[0]);
		render(
			<>
				<style>{'.tall-step { min-height: 3000px }'}</style>
				<FormRenderer config={tall} engine={engine} />
			</>,
		);
		const next = screen.getByRole('button', { name: 'Next' });
		next.scrollIntoView({ block: 'end' });
		next.focus();
		expect(window.scrollY).toBeGreaterThan(1000);
		await userEvent.keyboard('{Enter}');

		await expect.poll(() => document.activeElement).toBe(step('two'));
		const { top } = step('two')!.getBoundingClientRect();
		expect(top).toBeGreaterThanOrEqual(-1);
		expect(top).toBeLessThan(innerHeight);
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
