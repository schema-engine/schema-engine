import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

const runs: Array<{ id: string; trigger: string; field: unknown }> = [];
const engine = createFormEngine({
	elements: schemaFormRegistrations,
	actions: [
		{
			$type: 'record',
			schema: z.object({}),
			metadata: { name: 'Record' },
			execute: (context: { config: { id: string }; trigger: string; field?: unknown }) => {
				runs.push({ id: context.config.id, trigger: context.trigger, field: context.field });
				return { success: true };
			},
		},
	],
});

function renderForm(actions: Record<string, unknown>[]) {
	runs.length = 0;
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'field-triggers',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{ $type: 'input', id: 'email', name: 'email', label: 'Email' },
							{
								$type: 'radio',
								id: 'size',
								name: 'size',
								label: 'Size',
								options: [
									{ value: 'small', label: 'Small' },
									{ value: 'large', label: 'Large' },
								],
							},
							{ $type: 'input', id: 'after', name: 'after', label: 'After' },
						],
					},
				],
				actions,
			})}
		/>,
	);
}

const ran = (id: string) => runs.filter((run) => run.id === id);

test('Save a field when the user finishes editing it', async () => {
	renderForm([{ $type: 'record', id: 'save', triggers: ['field_commit'] }]);

	await userEvent.click(screen.getByLabelText('Email'));
	await userEvent.keyboard('a@b.c');
	await userEvent.click(screen.getByLabelText('After'));

	await vi.waitFor(() => expect(ran('save')).toHaveLength(1));
	expect(ran('save')[0]?.field).toMatchObject({
		path: 'email',
		value: 'a@b.c',
		valid: true,
		source: 'user',
	});
});

test('A visit that changes nothing is no commit', async () => {
	renderForm([{ $type: 'record', id: 'save', triggers: ['field_commit'] }]);

	await userEvent.click(screen.getByLabelText('Email'));
	await userEvent.click(screen.getByLabelText('After'));
	await new Promise((resolve) => setTimeout(resolve, 50));

	expect(ran('save')).toHaveLength(0);
});

test('Focus is reported once per visit', async () => {
	renderForm([{ $type: 'record', id: 'seen', triggers: ['field_focus'] }]);

	await userEvent.click(screen.getByLabelText('Email'));
	await userEvent.tab();
	expect(screen.getByRole('radio', { name: 'Small' })).toHaveFocus();
	await userEvent.keyboard('{ArrowDown}');
	await userEvent.click(screen.getByRole('radio', { name: 'Small' }));
	await userEvent.click(screen.getByRole('radio', { name: 'Large' }));
	await userEvent.click(screen.getByLabelText('After'));

	await vi.waitFor(() => expect(ran('seen')).toHaveLength(3));
	expect(ran('seen').map((run) => (run.field as { path: string }).path)).toEqual(['email', 'size', 'after']);
});
