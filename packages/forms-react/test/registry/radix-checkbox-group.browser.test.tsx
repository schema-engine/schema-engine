import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect, test, vi } from 'vitest';
import { createFormEngine, defineInput } from '@schema-engine/forms';
import { CheckboxGroupElementContract } from '@schema-engine/forms/default-elements';
import { FormCheckboxGroup } from '@/components/schema-engine/forms/inputs/form-checkbox-group';
import type { CheckboxGroupFieldProps } from '@/components/schema-engine/forms/inputs/form-checkbox-group.types';
import { FormRenderer } from '@/components/internals/form-renderer';

/** shadcn's Radix `checkbox` has no read-only state, so the shared checkbox group is tested over it. */
vi.mock('@/components/ui/checkbox', () => import('../../../../registry/radix/ui-stubs/checkbox'));

const picked = vi.fn();
const engine = createFormEngine({
	elements: [
		defineInput({
			...CheckboxGroupElementContract,
			render: (props: CheckboxGroupFieldProps) => <FormCheckboxGroup {...props} onChange={picked} />,
		}),
	],
});

test('a click on a read-only Radix checkbox group writes nothing', async () => {
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'locks',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{
								$type: 'checkbox-group',
								id: 'plan',
								name: 'plan',
								label: 'Plan',
								readOnly: true,
								options: [{ value: 'pro', label: 'Pro' }],
							},
						],
					},
				],
			})}
		/>,
	);

	await userEvent.click(screen.getByRole('checkbox', { name: 'Pro' }), { force: true });

	expect(screen.getByRole('checkbox', { name: 'Pro' })).not.toBeChecked();
	expect(picked).not.toHaveBeenCalled();
});
