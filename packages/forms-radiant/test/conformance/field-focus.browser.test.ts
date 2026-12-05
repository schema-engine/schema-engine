import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import { expect } from 'vitest';
import { createRoot } from '@ecopages/jsx/client';
import { describeFieldFocusBehaviour, type FieldFocusAdaptation } from '../../../../test-utils/field-focus-acceptance';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import '@/styles/appearance.css';
import '@/styles/hosts.css';

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

/**
 * Where Radiant markup is not the table's: the number field is a spinbutton, the one-time code is a fieldset of
 * slots entered at the first, a combobox opens from its trigger button, and it has no date, date range or phone
 * input element.
 *
 * @remarks
 * The label of a select, of the one-time code and of the drop zone is bound to nothing focusable, so pressing it
 * moves focus nowhere and is a leave (issue #536); each is listed with `labelRefocuses: false` until its label is
 * bound to its control.
 */
const adaptation: FieldFocusAdaptation = {
	lacks: ['date', 'date-range', 'phone-input'],
	instead: {
		number: { target: { role: 'spinbutton', name: 'Amount' } },
		'input-otp': { target: { role: 'textbox', name: 'Character 1 of 4' }, labelRefocuses: false },
		combobox: { target: { role: 'button', name: 'Show suggestions' } },
		select: { labelRefocuses: false },
		'drop-zone': { labelRefocuses: false },
	},
};

describeFieldFocusBehaviour(
	'Forms Radiant',
	async (config) => {
		const host = document.createElement('div');
		document.body.append(host);
		const root = createRoot(host);
		root.render(FormRenderer({ config: engine.validateForm(config), engine }));
		const form = new FormController(host.querySelector('rui-form')!);
		await expect.poll(() => form.container).toBeTruthy();
		return {
			container: form.container!,
			cleanup: () => {
				root.unmount();
				host.remove();
			},
		};
	},
	adaptation,
);
