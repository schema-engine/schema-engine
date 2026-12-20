import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { ArrayElementRegistration } from '@/components/schema-engine/forms/inputs/form-array-elements.registration';
import { FormArrayElements } from '@/components/schema-engine/forms/inputs/form-array-elements';

const engine = createFormEngine({ elements: [InputElementRegistration, ArrayElementRegistration] });

const authored = {
	id: 'array-of-arrays',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'arrayElements',
					id: 'matrix',
					name: 'matrix',
					label: 'Matrix',
					addButtonText: 'Add row',
					elements: [
						{
							$type: 'arrayElements',
							id: 'cells',
							name: 'cells',
							label: 'Cells',
							addButtonText: 'Add cell',
							elements: [{ $type: 'input', id: 'cell', name: 'cell', label: 'Cell' }],
						},
					],
				},
			],
		},
	],
};

const config = engine.validateForm(authored);

test('adding a row to an array of arrays adds an empty array', async () => {
	const onChange = vi.fn();
	render(<FormRenderer engine={engine} config={config} defaultValues={{ matrix: [['a']] }} onChange={onChange} />);

	await userEvent.click(screen.getByRole('button', { name: 'Add row' }));

	await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ matrix: [['a'], []] }));
});

/** An array type whose render copies the children with labels of its own. */
const relabelledRegistration = {
	...ArrayElementRegistration,
	render: (config: Parameters<typeof FormArrayElements>[0]) => (
		<FormArrayElements
			{...config}
			elements={config.elements.map((element) => ({ ...element, label: `${config.name} child` }))}
		/>
	),
};

test('an array whose render copies its children shows them and adds a row of their shape', async () => {
	const relabelling = createFormEngine({ elements: [InputElementRegistration, relabelledRegistration] });
	const onChange = vi.fn();
	render(
		<FormRenderer
			engine={relabelling}
			config={relabelling.validateForm(authored)}
			defaultValues={{ matrix: [['a']] }}
			onChange={onChange}
		/>,
	);
	expect(screen.getByText('matrix child')).toBeDefined();

	await userEvent.click(screen.getByRole('button', { name: 'Add row' }));

	await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ matrix: [['a'], []] }));
});
