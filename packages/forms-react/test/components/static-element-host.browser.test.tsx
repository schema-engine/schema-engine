import { render, screen } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FieldSetRegistration } from '@/components/schema-engine/forms/inputs/form-fieldset.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { SubmitButton } from '@/components/schema-engine/forms/actions/submit-button';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const engine = createFormEngine({
	elements: [InputElementRegistration, FieldSetRegistration, SubmitButtonElementRegistration],
});

function renderSubmit(submit: Record<string, unknown>) {
	const config = engine.validateForm({
		id: 'submit-host',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'city', name: 'city', label: 'City' },
					{ $type: 'submit', id: 'send', label: 'Send', ...submit },
				],
			},
		],
	});
	render(<FormRenderer config={config} engine={engine} onSubmit={() => undefined} />);
}

const button = () => screen.getByRole('button', { name: 'Send' });

describe('the submit button takes its place on the form grid', () => {
	test('applies its style and grid config', async () => {
		renderSubmit({
			style: { '--submit-accent': 'tomato' },
			grid: { marginBlockStart: '32px', justifySelf: 'end' },
		});
		await expect.element(button()).toBeVisible();

		const computed = getComputedStyle(button());
		expect(computed.getPropertyValue('--submit-accent')).toBe('tomato');
		expect(computed.marginTop).toBe('32px');
		expect(computed.justifySelf).toBe('end');
	});

	test('is hidden where its grid config hides it', async () => {
		await page.viewport(1280, 720);
		renderSubmit({ grid: { responsive: { md: { hidden: true } } } });

		await expect.poll(() => getComputedStyle(screen.getByText('Send')).display).toBe('none');
	});

	test.each([
		['nothing', {}, undefined],
		['a class', { className: 'author-submit' }, 'author-submit'],
		['a style', { style: { '--submit-accent': 'tomato' } }, undefined],
	])('is not a grid item with %s and no grid config', async (_case, submit, className) => {
		renderSubmit(submit);
		await expect.element(button()).toBeVisible();

		expect(button().className).toBe(cn(buttonVariants(), className));
		expect(button()).not.toHaveAttribute('data-se-theme');
	});

	test('writes its class once as a grid item', async () => {
		renderSubmit({ className: 'author-submit', grid: { justifySelf: 'end' } });
		await expect.element(button()).toBeVisible();

		expect(button()).toHaveClass('author-submit', 'se-form-field', 'se-grid-item');
		expect(
			button()
				.className.split(' ')
				.filter((name) => name === 'author-submit'),
		).toHaveLength(1);
	});

	test.each([
		['nothing', {}],
		['only a style', { style: { '--submit-accent': 'tomato' } }],
	])('keeps a full row of a subgrid with %s', async (_case, submit) => {
		const config = engine.validateForm({
			id: 'subgrid',
			grid: { columns: 2 },
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{
							$type: 'fieldSet',
							name: 'address',
							grid: { subgrid: true },
							elements: [
								{ $type: 'input', id: 'street', name: 'street', label: 'Street' },
								{ $type: 'submit', label: 'Send', ...submit },
							],
						},
					],
				},
			],
		});
		render(<FormRenderer config={config} engine={engine} onSubmit={() => undefined} />);
		await expect.element(button()).toBeVisible();

		expect(getComputedStyle(button()).gridColumn).toBe('1 / -1');
		expect(button().getBoundingClientRect().top).toBeGreaterThanOrEqual(
			screen.getByLabelText('Street').getBoundingClientRect().bottom,
		);
	});

	test('keeps its class and style when rendered directly', async () => {
		const config = engine.validateForm({ id: 'direct', steps: [{ id: 'main', title: 'Main', elements: [] }] });
		render(
			<FormRenderer config={config} engine={engine} onSubmit={() => undefined}>
				<SubmitButton
					$type="submit"
					label="Send"
					className="author-submit"
					style={{ '--submit-accent': 'tomato' }}
				/>
			</FormRenderer>,
		);
		await expect.element(button()).toBeVisible();

		expect(button()).toHaveClass('author-submit');
		expect(getComputedStyle(button()).getPropertyValue('--submit-accent')).toBe('tomato');
	});

	test('keeps them while a constraint shows it', async () => {
		renderSubmit({
			grid: { marginBlockStart: '32px' },
			constraints: [{ $type: 'show', field: 'city', operator: 'equals', value: 'go' }],
		});
		await userEvent.type(screen.getByLabelText('City'), 'go');
		await expect.element(button()).toBeVisible();

		expect(getComputedStyle(button()).marginTop).toBe('32px');
	});
});
