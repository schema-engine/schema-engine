import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createRoot } from '@ecopages/jsx/client';
import { FormController } from '@/adapters/radiant/controller';
import type { FormInstanceElement } from '@/components/form-instance.script';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createFormEngine } from '@schema-engine/forms';
import { WizardRecipe } from '@/recipes';
import { schemaFormRegistrations } from '@/registrations';

afterEach(() => document.body.replaceChildren());

const engine = createFormEngine({ elements: schemaFormRegistrations, recipes: [WizardRecipe] });

const config = engine.validateForm({
	id: 'wizard-focus',
	view: { $type: 'wizard' },
	steps: [
		{
			id: 'one',
			title: 'One',
			elements: [{ $type: 'input', id: 'name', name: 'name', label: 'Name', rules: [{ $type: 'required' }] }],
		},
		{ id: 'two', title: 'Two', elements: [] },
		{ id: 'three', title: 'Three', elements: [] },
	],
});

async function mountWizard(formConfig: typeof config = config) {
	const host = document.createElement('div');
	document.body.append(host);
	createRoot(host).render(FormRenderer({ config: formConfig, engine }));
	const ruiForm = host.querySelector('rui-form')!;
	await expect.poll(() => new FormController(ruiForm).container).toBeTruthy();
	const instance = host.querySelector<FormInstanceElement>('se-form-instance')!;
	const step = (id: string) => host.querySelector<HTMLElement>(`se-form-step[data-se-step="${id}"]`)!;
	const button = (label: string) =>
		[...host.querySelectorAll<HTMLElement>('se-wizard-actions button')].find(
			(candidate) => candidate.textContent?.trim() === label,
		);
	const name = () => host.querySelector<HTMLInputElement>('input[name="name"]')!;
	return { host, ruiForm, instance, step, button, name };
}

describe('a wizard step change keeps the keyboard user in the form', () => {
	test('focus stays off the page on first render', async () => {
		const { step } = await mountWizard();
		await expect.poll(() => step('one').hidden).toBe(false);
		expect(document.activeElement).toBe(document.body);
	});

	test('the step container is focusable only while it holds focus', async () => {
		const { instance, step, name } = await mountWizard();
		expect(step('one').hasAttribute('tabindex')).toBe(false);
		name().value = 'Ada';
		name().dispatchEvent(new Event('input', { bubbles: true }));
		expect(await instance.next()).toBe('moved');
		await expect.poll(() => document.activeElement).toBe(step('two'));
		expect(step('two').getAttribute('tabindex')).toBe('-1');

		step('two').blur();
		expect(step('two').hasAttribute('tabindex')).toBe(false);
		expect(step('two').hasAttribute('role')).toBe(false);
		expect(step('two').hasAttribute('aria-label')).toBe(false);
		expect(step('two').style.outline).toBe('');
	});

	test('a window that loses focus does not end the step focus', async () => {
		const { instance, step, name } = await mountWizard();
		name().value = 'Ada';
		name().dispatchEvent(new Event('input', { bubbles: true }));
		await instance.next();
		await expect.poll(() => document.activeElement).toBe(step('two'));

		step('two').dispatchEvent(new FocusEvent('blur'));
		expect(step('two').getAttribute('tabindex')).toBe('-1');
		expect(step('two').getAttribute('role')).toBe('group');
	});

	test('focus held outside the form is left alone when app code moves the wizard', async () => {
		const { instance, name } = await mountWizard();
		name().value = 'Ada';
		name().dispatchEvent(new Event('input', { bubbles: true }));
		const elsewhere = document.createElement('input');
		document.body.append(elsewhere);
		elsewhere.focus();

		expect(await instance.next()).toBe('moved');
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		expect(document.activeElement).toBe(elsewhere);
	});

	test('an empty title is named by its position', async () => {
		const { instance, step } = await mountWizard(
			engine.validateForm({
				id: 'untitled',
				view: { $type: 'wizard' },
				steps: [
					{ id: 'one', title: 'One', elements: [] },
					{ id: 'two', title: '', elements: [] },
				],
			}),
		);
		expect(await instance.next()).toBe('moved');

		await expect.poll(() => document.activeElement).toBe(step('two'));
		expect(step('two').getAttribute('aria-label')).toBe('Step 2');
	});

	test('a tall step that opens above the viewport is scrolled into view', async () => {
		const tall = document.createElement('style');
		tall.textContent = '.tall-step { display: block; min-height: 3000px }';
		document.head.append(tall);
		const { instance, step, button } = await mountWizard(
			engine.validateForm({
				id: 'tall',
				view: { $type: 'wizard' },
				steps: [
					{ id: 'one', title: 'One', className: 'tall-step', elements: [] },
					{ id: 'two', title: 'Two', className: 'tall-step', elements: [] },
				],
			}),
		);
		await expect.poll(() => button('Next')).toBeTruthy();
		button('Next')!.scrollIntoView({ block: 'end' });
		expect(window.scrollY).toBeGreaterThan(1000);
		expect(await instance.next()).toBe('moved');

		await expect.poll(() => document.activeElement).toBe(step('two'));
		const { top } = step('two').getBoundingClientRect();
		expect(top).toBeGreaterThanOrEqual(-1);
		expect(top).toBeLessThan(innerHeight);
		tall.remove();
	});

	test('Next by keyboard moves focus to the new step, down to the last step where Next becomes Submit', async () => {
		const { step, button, name } = await mountWizard();
		name().value = 'Ada';
		name().dispatchEvent(new Event('input', { bubbles: true }));
		await expect.poll(() => button('Next')).toBeTruthy();
		button('Next')!.focus();

		await userEvent.keyboard('{Enter}');
		await expect.poll(() => document.activeElement).toBe(step('two'));
		expect(step('two').getAttribute('aria-label')).toBe('Two');
		expect(step('two').getAttribute('role')).toBe('group');

		button('Next')!.focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => button('Submit')).toBeTruthy();
		await expect.poll(() => document.activeElement).toBe(step('three'));
	});

	test('Previous by keyboard moves focus to the step, also when Previous becomes disabled on the first step', async () => {
		const { instance, step, button, name } = await mountWizard();
		name().value = 'Ada';
		name().dispatchEvent(new Event('input', { bubbles: true }));
		await instance.next();
		await expect.poll(() => document.activeElement).toBe(step('two'));

		button('Previous')!.focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => (button('Previous') as HTMLButtonElement).disabled).toBe(true);
		await expect.poll(() => document.activeElement).toBe(step('one'));
	});

	test('a Next that fails validation focuses the first invalid field and stays on the step', async () => {
		const { instance, button, name } = await mountWizard();
		await expect.poll(() => button('Next')).toBeTruthy();
		button('Next')!.focus();
		await userEvent.keyboard('{Enter}');

		await expect.poll(() => document.activeElement).toBe(name());
		expect(instance.getContextValue().current).toBe('one');
	});

	test('a jump with goTo moves focus to the step it lands on', async () => {
		const { instance, step, name } = await mountWizard();
		name().value = 'Ada';
		name().dispatchEvent(new Event('input', { bubbles: true }));
		expect(await instance.next()).toBe('moved');
		await expect.poll(() => document.activeElement).toBe(step('two'));
		(document.activeElement as HTMLElement).blur();

		expect(await instance.goTo('one')).toBe('moved');
		await expect.poll(() => document.activeElement).toBe(step('one'));
	});
});
