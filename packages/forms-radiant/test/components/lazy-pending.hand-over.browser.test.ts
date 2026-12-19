import { createRoot } from '@ecopages/jsx/client';
import { announceControlConnect, registerFieldControl } from '@ecopages/radiant-ui/form';
import { NumberElementContract, type ElementBinding } from '@schema-engine/forms/default-elements';
import { expect, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormNumber, NUMBER_TAG } from '@/elements/inputs/form-number.view';
import { lazyRender } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';

/**
 * A pending field over a real `rui-form` and container, which reports every control it can read as valid, and a widget
 * that has a verdict of its own once it is there: a stand-in for the number input, so this file never imports the
 * module that defines the real one.
 */
const arrival = Promise.withResolvers<void>();

/** Defines the stand-in once `arrival` resolves, with the verdict it has of the value it was given. */
async function importStandIn(): Promise<void> {
	await arrival.promise;
	registerFieldControl(NUMBER_TAG, {
		read: (host) => Number(host.getAttribute('value') ?? ''),
		write: () => undefined,
		validity: () => ({ valid: false, type: 'rangeUnderflow', params: { min: 5 } }),
	});
	customElements.define(
		NUMBER_TAG,
		class extends HTMLElement {
			connectedCallback(): void {
				announceControlConnect(this);
			}
		},
	);
}

const lazyNumber = {
	...NumberElementContract,
	render: lazyRender(NUMBER_TAG, importStandIn, FormNumber),
} satisfies ElementBinding<typeof NumberElementContract>;

const engine = createRadiantFormEngine({ elements: [lazyNumber] });

test('the load fact stands while the form reports its controls and after a reset, and gives way to the verdict of the widget', async () => {
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	createRoot(root).render(
		FormRenderer({
			config: engine.validateForm({
				id: 'hand-over',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [{ $type: 'number', name: 'age', label: 'Age', defaultValue: 1 }],
					},
				],
			}),
			engine,
		}),
	);
	await expect.poll(() => root.querySelector(NUMBER_TAG)).toBeTruthy();
	const ruiForm = root.querySelector('rui-form')!;
	const form = new FormController(ruiForm);
	await expect.poll(() => form.container).toBeTruthy();
	const container = form.container!;
	/** Asks without recording, so no change of the form's state comes in between to have the fact written again. */
	const valid = () => container.checkValidity(['age']);
	await expect.poll(valid).toBe(false);

	/** Takes the field off the page and puts it back, which registers it with `rui-form` anew. */
	const field = root.querySelector(NUMBER_TAG)!.closest('se-field')!;
	field.parentElement!.append(field);
	await new Promise((resolve) => setTimeout(resolve, 20));
	await expect(valid()).resolves.toBe(false);

	ruiForm.sync();
	await expect(valid()).resolves.toBe(false);

	container.reset();
	await expect(valid()).resolves.toBe(false);

	root.querySelector('form')!.reset();
	await new Promise((resolve) => setTimeout(resolve, 20));
	await expect(valid()).resolves.toBe(false);

	arrival.resolve();

	await customElements.whenDefined(NUMBER_TAG);
	await new Promise((resolve) => setTimeout(resolve, 20));
	/** Still asked without recording: a recorded check would have the form report its controls again on any change. */
	await expect(valid()).resolves.toBe(false);

	const age = async () => {
		await container.validate();
		return container.getSnapshot().errors['age'];
	};
	await expect.poll(age).toMatchObject({ type: 'rangeUnderflow', params: { min: 5 } });
	await new Promise((resolve) => setTimeout(resolve, 20));
	const error = await age();
	expect(error?.all).toHaveLength(1);
	expect(error).toMatchObject({ type: 'rangeUnderflow' });
});
