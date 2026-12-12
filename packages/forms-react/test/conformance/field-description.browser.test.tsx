import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { describeFieldDescription } from '../../../../test-utils/field-description-acceptance';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

/**
 * The two controls that render a popup in a portal come from the real Base UI kit the Storybook project uses, as in
 * the focus conformance test.
 */
vi.mock('@/components/ui/select', () => import('../../.storybook/ui/select'));
vi.mock('@/components/ui/popover', () => import('../../.storybook/ui/popover'));

const engine = createFormEngine({ elements: schemaFormRegistrations });

/**
 * The zone's primitive passes none of the field's control props to its button, so the zone has no `aria-describedby`
 * until issue #536 binds them.
 */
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
	{ awaiting: { 'drop-zone': '#536' } },
);
