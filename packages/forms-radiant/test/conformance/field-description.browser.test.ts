import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import { expect } from 'vitest';
import { createRoot } from '@ecopages/jsx/client';
import { describeFieldDescription } from '../../../../test-utils/field-description-acceptance';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import '@/styles/appearance.css';
import '@/styles/hosts.css';

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

/** Radiant has no date, date range or phone input element. */
describeFieldDescription(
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
	{
		lacks: ['date', 'date-range', 'phone-input'],
		descriptionNotWired: {
			array: "the fieldset's aria-describedby names the array's error only (describeGroup in form-array-elements.tsx), and the description paragraph carries no id",
		},
		controlRoles: { number: 'spinbutton', 'input-otp': 'group' },
		namedElsewhere: {
			'drop-zone':
				'its control is a file input, which has no ARIA role, and field-focus.browser.test.ts checks the label names it',
		},
	},
);
