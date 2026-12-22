import { render } from '@testing-library/react';
import { createFormEngine } from '@schema-engine/forms';
import { describeFieldFocusBehaviour } from '../../../../test-utils/field-focus-acceptance';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

const engine = createFormEngine({ elements: schemaFormRegistrations });

describeFieldFocusBehaviour(
	'Forms React',
	async (config) => {
		const probed: Partial<FormStateContextValue> = {};
		function Probe() {
			Object.assign(probed, useFormStateContext());
			return null;
		}
		const view = render(
			<FormRenderer config={engine.validateForm(config)} engine={engine}>
				<Probe />
			</FormRenderer>,
		);
		if (!probed.container) throw new Error('The form did not mount.');
		return { container: probed.container, cleanup: view.unmount };
	},
	{
		/*
		 * A Base UI thumb holds a visually hidden input, so a pointer presses the slider itself. The slider is a group,
		 * not a labelable element, so a press of its label focuses nothing.
		 */
		instead: { slider: { target: { role: 'group', name: 'Level' }, labelRefocuses: false } },
	},
);
