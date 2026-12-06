import { render, screen, waitFor } from '@testing-library/react';
import * as z from 'zod/mini';
import type { FormRuntime } from '@schema-engine/forms';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { schemaFormRecipeRegistrations } from '@/components/schema-engine/forms/recipes/registrations';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormRuntime } from '@/hooks';
import '@/components/schema-engine/forms/recipes/recipes.css';

const engine = createFormEngine({ elements: [InputElementRegistration], recipes: [...schemaFormRecipeRegistrations] });

const contact = {
	id: 'contact',
	title: 'Contact',
	elements: [{ $type: 'input', id: 'email', name: 'email', label: 'Email', rules: [{ $type: 'required' }] }],
};
const address = {
	id: 'address',
	title: 'Address',
	elements: [{ $type: 'input', id: 'street', name: 'street', label: 'Street', rules: [{ $type: 'required' }] }],
};

function renderForm(view: Record<string, unknown>, steps: unknown[]) {
	const onSubmit = vi.fn();
	const config = engine.validateForm({ id: 'step-count', title: 'Sign up', view, steps });
	const result = render(<FormRenderer config={config} engine={engine} onSubmit={onSubmit} />);
	return { ...result, onSubmit };
}

describe('a single-step recipe shows every step on one page', () => {
	test('a card with two steps shows both, names the form, and submits them with one press', async () => {
		const { container, onSubmit } = renderForm({ $type: 'card' }, [contact, address]);

		const card = container.querySelector('.se-card-shell__card')!;
		expect(card).toContainElement(screen.getByLabelText(/Email/));
		expect(card).toContainElement(screen.getByLabelText(/Street/));
		expect(screen.getByRole('banner')).toHaveTextContent('Sign up');
		expect(screen.getByRole('banner')).not.toHaveTextContent('Contact');

		await userEvent.type(screen.getByLabelText(/Email/), 'a@b.c');
		await userEvent.type(screen.getByLabelText(/Street/), 'Main 1');
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ email: 'a@b.c', street: 'Main 1' });
	});

	test('a card leaves out a skipped step, so its shell keeps one gap between the steps it shows', () => {
		const skippedUnlessMore = {
			id: 'extra',
			title: 'Extra',
			constraints: [{ $type: 'show', field: 'email', operator: 'equals', value: 'more' }],
			elements: [{ $type: 'input', id: 'note', name: 'note', label: 'Note' }],
		};
		const { container } = renderForm({ $type: 'card' }, [contact, skippedUnlessMore, address]);

		expect(container.querySelectorAll('.se-form-step')).toHaveLength(2);
		expect(container.querySelector('[data-se-step="extra"]')).toBeNull();
	});

	test('a card with one step keeps the step title in its header', () => {
		renderForm({ $type: 'card' }, [contact]);

		expect(screen.getByRole('banner')).toHaveTextContent('Contact');
	});
});

describe('a wizard recipe shows one step at a time, even a single one', () => {
	test('a wizard with one step shows its header, progress at 1 of 1 and submits', async () => {
		const { onSubmit } = renderForm({ $type: 'wizard' }, [contact]);

		expect(screen.getByRole('banner')).toHaveTextContent('Contact');
		expect(screen.getByText('Step 1 of 1')).toBeInTheDocument();
		expect(screen.getByRole('button', { current: 'step' })).toHaveAccessibleName(/Contact/);
		expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();

		await userEvent.type(screen.getByLabelText(/Email/), 'a@b.c');
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ email: 'a@b.c' });
	});
});

describe('a form with no view shows one step at a time, as its runtime walks them', () => {
	const noRecipeEngine = createFormEngine({ elements: [InputElementRegistration, SubmitButtonElementRegistration] });
	const steps = [
		contact,
		{ ...address, elements: [...address.elements, { $type: 'submit', id: 'send', name: 'send', label: 'Send' }] },
	];

	test('it renders only the current step, Enter moves to the next and Send submits both', async () => {
		const onSubmit = vi.fn();
		const config = noRecipeEngine.validateForm({ id: 'no-view', steps });
		render(<FormRenderer config={config} engine={noRecipeEngine} onSubmit={onSubmit} />);

		expect(config.view).toBeUndefined();
		expect(screen.getByLabelText(/Email/)).toBeInTheDocument();
		expect(screen.queryByLabelText(/Street/)).toBeNull();

		await userEvent.type(screen.getByLabelText(/Email/), 'a@b.c{Enter}');
		await screen.findByLabelText(/Street/);
		expect(screen.queryByLabelText(/Email/)).toBeNull();
		expect(onSubmit).not.toHaveBeenCalled();

		await userEvent.type(screen.getByLabelText(/Street/), 'Main 1');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ email: 'a@b.c', street: 'Main 1' });
	});
});

test('a wizard keeps its current step while it moves off it once the step became skipped', async () => {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	const heldEngine = createFormEngine({
		elements: [InputElementRegistration],
		recipes: [...schemaFormRecipeRegistrations],
		actions: [
			{
				$type: 'hold',
				schema: z.object({}),
				metadata: { name: 'Hold' },
				execute: async () => {
					await held;
					return { success: true };
				},
			},
		],
	});
	const config = heldEngine.validateForm({
		id: 'held',
		view: { $type: 'wizard' },
		steps: [
			contact,
			{
				id: 'company',
				title: 'Company',
				constraints: [{ $type: 'show', field: 'email', operator: 'equals', value: 'co' }],
				elements: [{ $type: 'input', id: 'org', name: 'org', label: 'Organisation' }],
				actions: [{ id: 'hold', $type: 'hold', triggers: ['step_leave'] }],
			},
			address,
		],
	});
	let runtime: FormRuntime | undefined;
	function Grab() {
		runtime = useFormRuntime();
		return null;
	}
	render(
		<FormRenderer config={config} engine={heldEngine}>
			<Grab />
		</FormRenderer>,
	);
	runtime!.container.setValue('email', 'co');
	expect(await runtime!.next()).toBe('moved');
	await screen.findByLabelText(/Organisation/);

	runtime!.container.setValue('email', 'a@b.c');
	await waitFor(() => expect(runtime!.getSnapshot().navigating).toBe(true));

	expect(runtime!.getSnapshot().current).toBe('company');
	expect(document.querySelector('[data-se-step="company"]')).not.toBeNull();
	expect(screen.getByRole('banner')).toBeInTheDocument();

	release();
	await screen.findByLabelText(/Email/);
});

describe('the wizard shell takes a surface', () => {
	test('an unpicked wizard stays frameless', () => {
		const { container } = renderForm({ $type: 'wizard' }, [contact, address]);

		const shell = container.querySelector<HTMLElement>('.se-stack-shell')!;
		expect(getComputedStyle(shell).borderTopWidth).toBe('0px');
		expect(getComputedStyle(shell).boxShadow).toBe('none');
	});

	test.each([
		['flat', '0px', true],
		['outlined', '1px', true],
		['elevated', '1px', false],
	])('surface %s frames the wizard as it frames a card', (surface, border, noShadow) => {
		const { container } = renderForm({ $type: 'wizard', shell: { appearance: { surface } } }, [contact, address]);

		const shell = container.querySelector<HTMLElement>('.se-stack-shell')!;
		expect(shell).toHaveAttribute('data-se-surface', surface);
		expect(getComputedStyle(shell).borderTopWidth).toBe(border);
		expect(getComputedStyle(shell).boxShadow === 'none').toBe(noShadow);
	});
});
