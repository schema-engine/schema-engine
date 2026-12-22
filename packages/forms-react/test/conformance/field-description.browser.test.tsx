import { render } from '@testing-library/react';
import { createFormEngine } from '@schema-engine/forms';
import { describeFieldDescription } from '../../../../test-utils/field-description-acceptance';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

const engine = createFormEngine({ elements: schemaFormRegistrations });

describeFieldDescription(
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
		/* A Base UI checkbox is the element with the role; its own native input is hidden from assistive technology. */
		groupMembers: { 'checkbox-group': '[role="checkbox"]' },
	},
);
