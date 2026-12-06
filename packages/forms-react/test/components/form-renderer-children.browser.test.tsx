import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@schema-engine/forms';
import { defineRecipeSpec } from '@schema-engine/forms/recipes';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useOptionalViewContext } from '@/contexts/view-context';
import { useFormWizard } from '@/hooks/use-form-context';
import { defineRecipe } from '@/primitives';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';

const recipe = defineRecipe(
	defineRecipeSpec({
		$type: 'plain',
		kind: 'single-step',
		metadata: { name: 'Plain', description: 'A recipe with one empty header' },
		slotSchemas: { header: z.strictObject({}) },
	}),
	{ slots: { header: () => null } },
);
const engine = createFormEngine({ elements: [InputElementRegistration], recipes: [recipe] });
const steps = [
	{ id: 'main', title: 'Main', elements: [{ $type: 'input' as const, id: 'name', name: 'name', label: 'Name' }] },
];

/** What a child of `FormRenderer` reads: the active step of the view context, if any, and of the wizard. */
function Probe() {
	const view = useOptionalViewContext();
	const { current } = useFormWizard();
	return (
		<output>
			{view ? view.activeStep.id : 'no view'} / {current}
		</output>
	);
}

describe('a child of FormRenderer', () => {
	test('reads the view context when the form has a view, and the wizard either way', () => {
		const { unmount } = render(
			<FormRenderer engine={engine} config={engine.defineForm({ id: 'viewed', view: { $type: 'plain' }, steps })}>
				<Probe />
			</FormRenderer>,
		);
		expect(screen.getByRole('status')).toHaveTextContent('main / main');
		unmount();

		render(
			<FormRenderer engine={engine} config={engine.defineForm({ id: 'bare', steps })}>
				<Probe />
			</FormRenderer>,
		);
		expect(screen.getByRole('status')).toHaveTextContent('no view / main');
	});
});
