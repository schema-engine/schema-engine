import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import { describe, expect, test } from 'vitest';
import { getByLabelText, getByRole, getByText } from '@testing-library/dom';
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
 * Where Radiant markup is not the table's: the number field is a spinbutton, the one-time code is a group of slots
 * entered at the first, a combobox opens from its trigger button, and it has no date, date range or phone input
 * element.
 *
 * @remarks
 * The label of a select is bound to its trigger, a `div` that a browser does not focus from a label, so pressing it
 * moves focus nowhere and is a leave (issue #536); it is listed with `labelRefocuses: false` until the Radiant UI
 * that focuses the trigger from its label is the one this package is built against.
 */
const adaptation: FieldFocusAdaptation = {
	lacks: ['date', 'date-range', 'phone-input'],
	instead: {
		number: { target: { role: 'spinbutton', name: 'Amount' } },
		'input-otp': { target: { role: 'textbox', name: 'Character 1 of 4' } },
		combobox: { target: { role: 'button', name: 'Show suggestions' } },
		select: { labelRefocuses: false },
	},
};

const singleElementForm = (element: Record<string, unknown>) => ({
	id: 'field-label',
	steps: [{ id: 'main', title: 'Main', elements: [element] }],
});

async function mountForm(config: Record<string, unknown>) {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	root.render(FormRenderer({ config: engine.validateForm(config), engine }));
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	return {
		host,
		container: form.container!,
		cleanup: () => {
			root.unmount();
			host.remove();
		},
	};
}

describeFieldFocusBehaviour('Forms Radiant', mountForm, adaptation);

/**
 * What a label gives its control, for the elements whose label is bound to something that is not a plain input.
 *
 * @remarks `control` is the labelable element the label's `for` must resolve to: a press on the label focuses it,
 * and it is what the browser reads the label's text into. The one-time code names its group with the label and each
 * slot with its own position, so the label is the group's name and the slot a press focuses keeps `Character 1 of 4`.
 */
describe('Forms Radiant: the label of a field names and focuses its control', () => {
	test('a drop zone is named by its label, which binds its file input', async () => {
		const { host, cleanup } = await mountForm(
			singleElementForm({ $type: 'drop-zone', id: 'files', name: 'files', label: 'Files' }),
		);
		try {
			const label = getByText(host, 'Files') as HTMLLabelElement;
			const input = host.querySelector<HTMLInputElement>('input[type="file"]');

			expect(input).not.toBeNull();
			await expect.poll(() => label.control, { message: 'the label binds the file input' }).toBe(input);
			expect(getByLabelText(host, /^Files/, { selector: 'input' }), 'the file input is named by the label').toBe(
				input,
			);
			expect(host.querySelectorAll(`[id="${input?.id}"]`), 'one element carries the control id').toHaveLength(1);
		} finally {
			cleanup();
		}
	});

	test("a press on a drop zone's label clicks its file input once", async () => {
		const { host, cleanup } = await mountForm(
			singleElementForm({ $type: 'drop-zone', id: 'files', name: 'files', label: 'Files' }),
		);
		try {
			const label = getByText(host, 'Files') as HTMLLabelElement;
			const input = host.querySelector<HTMLInputElement>('input[type="file"]');
			await expect.poll(() => label.control).toBe(input);
			let replays = 0;
			const click = input!.click.bind(input);
			input!.click = () => {
				replays += 1;
				click();
			};
			input?.addEventListener('click', (event) => event.preventDefault());

			label.click();

			expect(replays, 'the label opens the chooser itself; the surface does not click the input again').toBe(0);
		} finally {
			cleanup();
		}
	});

	test('a one-time code names its group with the label and binds its first slot', async () => {
		const { host, cleanup } = await mountForm(
			singleElementForm({ $type: 'input-otp', id: 'otp', name: 'otp', label: 'One-time code', length: 4 }),
		);
		try {
			const label = getByText(host, 'One-time code') as HTMLLabelElement;
			const first = getByRole(host, 'textbox', { name: 'Character 1 of 4' });

			await expect.poll(() => label.control, { message: 'the label binds the first slot' }).toBe(first);
			expect(getByRole(host, 'group', { name: 'One-time code' }), 'the label names the group').toBe(
				host.querySelector('fieldset'),
			);
			expect(
				getByRole(host, 'textbox', { name: 'Character 4 of 4' }),
				'each slot keeps its own name',
			).toBeTruthy();
		} finally {
			cleanup();
		}
	});

	test('a select is named by its label', async () => {
		const { host, cleanup } = await mountForm(
			singleElementForm({
				$type: 'select',
				id: 'fruit',
				name: 'fruit',
				label: 'Fruit',
				options: [{ value: 'pear', label: 'Pear' }],
			}),
		);
		try {
			expect(getByRole(host, 'combobox', { name: 'Fruit' })).toBe(host.querySelector('[data-select-trigger]'));
		} finally {
			cleanup();
		}
	});
});
