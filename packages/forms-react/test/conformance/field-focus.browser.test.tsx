import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { describeFieldFocusBehaviour, type FieldFocusAdaptation } from '../../../../test-utils/field-focus-acceptance';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

/**
 * The two controls that render a popup in a portal come from the real Base UI kit the Storybook project uses
 * (shadcn's base-nova), not the bare-element stubs the other tests render with: a stub popup is never a portal.
 */
vi.mock('@/components/ui/select', () => import('../../.storybook/ui/select'));
vi.mock('@/components/ui/popover', () => import('../../.storybook/ui/popover'));

const engine = createFormEngine({ elements: schemaFormRegistrations });

/**
 * Where React markup is not the table's: the label of the drop zone is bound by `htmlFor` to an id that no element of the
 * zone carries, so it focuses nothing and pressing it is a leave.
 */
const adaptation: FieldFocusAdaptation = {
	instead: { 'drop-zone': { labelRefocuses: false } },
};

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
	adaptation,
);
