import '@ecopages/radiant/client/install-hydrator';
import { ComboboxElementContract, RadioElementContract } from '@schema-engine/forms/default-elements';
import { expect, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormInstanceElement } from '@/components/form-instance.script';
import { FormStepElement } from '@/components/form-step';
import { ConstraintElement } from '@/components/internals/constraint-element';
import { FormRendererElement } from '@/components/internals/form-renderer.script';
import { FormFieldElement } from '@/elements/form-field';
import { FormCombobox, COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { lazyRender, loadLazyElements } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';
import { SelectElementRegistration } from '@/elements/inputs/form-select.registration';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { FormRadio, RADIO_GROUP_TAG } from '@/elements/inputs/form-radio.view';

/**
 * A combobox whose module is out of reach until `network.online`: the lazy registration of the package with an
 * importer the test controls. Nothing here imports the module that defines `se-combobox` until it comes online.
 * `network.hold` is a response that is slow: the importer settles only once it resolves.
 */
export const network = { online: false, attempts: 0, hold: Promise.resolve() };

/** Makes the next loads slow until the returned function is called, which lets them settle. */
export function holdNetwork(): () => void {
	const { promise, resolve } = Promise.withResolvers<void>();
	network.hold = promise;
	return resolve;
}

export const flakyCombobox = {
	...ComboboxElementContract,
	render: lazyRender(
		COMBOBOX_TAG,
		() => {
			network.attempts += 1;
			return network.hold.then(() =>
				network.online ? import('@/elements/inputs/form-combobox') : Promise.reject(new Error('offline')),
			);
		},
		FormCombobox,
	),
};

/** A radio group that loads from its own module, so the combobox's failing module is the only one out of reach. */
const lazyRadio = {
	...RadioElementContract,
	render: lazyRender(RADIO_GROUP_TAG, () => import('@/elements/inputs/form-radio'), FormRadio),
};

/** The registrations of the choice form: a select, a lazy radio group and the combobox that cannot load. */
const elements = [
	InputElementRegistration,
	SelectElementRegistration,
	lazyRadio,
	flakyCombobox,
	SubmitButtonElementRegistration,
];

/** The app's words for the issue, as `formatIssue` is where an app words any issue: the package has none of its own. */
const formatIssue = (issue: { type: string }) => (issue.type === 'loadFailed' ? 'The field could not load' : '');

export const engine = createRadiantFormEngine({
	elements,
	formatIssue,
});

/** The same engine of an app that words no issue: the field is failed and says nothing. */
export const silentEngine = createRadiantFormEngine({ elements });

export const hosts = [FormRendererElement, FormInstanceElement, FormStepElement, ConstraintElement, FormFieldElement];

export { loadLazyElements };

export const config = {
	id: 'lazy-failure',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'combobox',
					id: 'team',
					name: 'team',
					label: 'Team',
					options: [
						{ value: 'news', label: 'News' },
						{ value: 'support', label: 'Support' },
					],
					defaultValue: 'support',
				},
			],
		},
	],
};

/** Presses inside the form, which tries a failed widget again. */
export function press(root: Element): void {
	root.querySelector('se-form-instance')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
}

/** The field of a host, as the form holds it. */
export const fieldOf = (host: HTMLElement): FormFieldElement => host.closest<FormFieldElement>('se-field')!;

/** What a visitor and the form see of a widget that did not load, whether the server or the client printed its host. */
export async function expectFailed(form: FormController, host: HTMLElement): Promise<void> {
	await expect.poll(() => host.hasAttribute('data-load-failed')).toBe(true);
	expect(fieldOf(host).readOnly).toBe(true);
	expect(customElements.get(COMBOBOX_TAG)).toBeUndefined();

	await expect.poll(() => form.container).toBeTruthy();
	await expect(form.container!.validate()).resolves.toMatchObject({ outcome: 'invalid' });
	expect(form.container!.getSnapshot().errors['team']).toMatchObject({
		type: 'loadFailed',
		params: { tag: COMBOBOX_TAG },
	});
}

/** A submit that the failed field blocks moves focus into the field, which a keyboard or screen reader user then finds. */
export async function expectFocusOnFailed(root: Element, host: HTMLElement): Promise<void> {
	root.querySelector('form')!.requestSubmit();
	await expect.poll(() => host.contains(document.activeElement)).toBe(true);
	await expect
		.poll(() => {
			const id = document.activeElement?.getAttribute('aria-describedby');
			return id ? document.getElementById(id)?.textContent : null;
		})
		.toContain('The field could not load');
	expect(host.matches('[tabindex], [data-combobox-input]') || host.querySelector('input') !== null).toBe(true);
}

/** Watches what the form is told: the facts of `reportNative`. */
export function watchFacts(form: FormController) {
	return vi.spyOn(form.container!, 'reportNative');
}

/** A press while offline tries again and the field stays failed, and a press after the network is back loads the widget. */
export async function expectRetriedThenRecovered(
	form: FormController,
	host: HTMLElement,
	root: Element,
): Promise<void> {
	const attempts = network.attempts;
	press(root);
	await expect.poll(() => network.attempts).toBe(attempts + 1);
	await expect.poll(() => host.hasAttribute('data-load-failed')).toBe(true);

	const facts = watchFacts(form);
	network.online = true;
	press(root);

	await expect.poll(() => customElements.get(COMBOBOX_TAG)).toBeDefined();
	await expectRecovered(form, host, facts);
}

/** The host is enabled, the field is as authored, and the form was told to forget the fact. */
export async function expectRecovered(
	form: FormController,
	host: HTMLElement,
	facts: ReturnType<typeof watchFacts>,
): Promise<void> {
	await expect.poll(() => host.hasAttribute('data-load-failed')).toBe(false);
	expect(host.hasAttribute('aria-disabled')).toBe(false);
	expect(fieldOf(host).readOnly).toBe(false);
	expect(facts).toHaveBeenCalledWith({ team: null }, { held: true });
	await expect(form.container!.validate()).resolves.toMatchObject({ outcome: 'passed' });
	expect(form.container!.getSnapshot().errors['team']).toBeUndefined();
}

/** The choice form with a submit button, which a visitor can press while a chunk is still on its way. */
export const configWithSubmit = {
	...config,
	steps: [{ ...config.steps[0], elements: [...config.steps[0].elements, { $type: 'submit', label: 'Send' }] }],
};

/** What the form announced of a submission: `start` follows a validation that passed, `invalid` one that did not. */
export function watchSubmission(root: Element): string[] {
	const events: string[] = [];
	const form = root.querySelector('rui-form')!;
	for (const type of ['start', 'invalid', 'complete']) {
		form.addEventListener(`se-action-submit-${type}`, () => events.push(type));
	}
	return events;
}
