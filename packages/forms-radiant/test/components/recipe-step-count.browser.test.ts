import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createRoot } from '@ecopages/jsx/client';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { radiantRecipes } from '@/recipes';
import { createFormEngine, type FormEngineRuntime } from '@schema-engine/forms';
import '@/index.css';

afterEach(() => document.body.replaceChildren());

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations, recipes: [...radiantRecipes] });

const contact = {
	id: 'contact',
	title: 'Contact',
	elements: [{ $type: 'input', id: 'email', name: 'email', label: 'Email', rules: [{ $type: 'required' }] }],
};
const address = {
	id: 'address',
	title: 'Address',
	elements: [{ $type: 'input', id: 'street', name: 'street', label: 'Street', rules: [{ $type: 'required' }] }],
};

async function mount(
	view: Record<string, unknown> | undefined,
	steps: unknown[],
	formEngine: FormEngineRuntime = engine,
) {
	const host = document.createElement('div');
	document.body.append(host);
	const onSubmit = vi.fn(async (_values: unknown) => {});
	const config = formEngine.validateForm({ id: 'step-count', title: 'Sign up', ...(view && { view }), steps });
	createRoot(host).render(FormRenderer({ config, engine: formEngine, onSubmit }));
	await expect.poll(() => host.querySelector('input[name="email"]')).toBeTruthy();
	const input = (name: string) => host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
	const submit = () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
	const visible = (name: string) => input(name).closest<HTMLElement>('se-form-step')?.hidden === false;
	return { host, onSubmit, input, submit, visible, config };
}

describe('a single-step recipe shows every step on one page', () => {
	test('a card with two steps shows both, names the form, and submits them with one press', async () => {
		const { host, onSubmit, input, submit, visible } = await mount({ $type: 'card' }, [contact, address]);

		await expect.poll(() => [visible('email'), visible('street')]).toEqual([true, true]);
		expect(host.querySelector('.card-shell__card')?.contains(input('street'))).toBe(true);
		await expect.poll(() => host.querySelector('.se-step-header')?.textContent).toContain('Sign up');
		expect(host.querySelector('.se-step-header')?.textContent).not.toContain('Contact');

		await userEvent.type(input('email'), 'a@b.c');
		await userEvent.type(input('street'), 'Main 1');
		await userEvent.click(submit());

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ email: 'a@b.c', street: 'Main 1' });
	});

	test('a card with one step keeps the step title in its header', async () => {
		const { host } = await mount({ $type: 'card' }, [contact]);

		await expect.poll(() => host.querySelector('.se-step-header')?.textContent).toContain('Contact');
	});
});

describe('a wizard recipe shows one step at a time, even a single one', () => {
	test('a wizard with one step shows its header, progress at 1 of 1 and submits', async () => {
		const { host, onSubmit, input, submit } = await mount({ $type: 'wizard' }, [contact]);

		await expect.poll(() => host.querySelector('.se-step-header')?.textContent).toContain('Contact');
		await expect.poll(() => host.querySelector('.se-wizard-actions')?.textContent).toContain('Step 1 of 1');
		expect(host.querySelector('[aria-current="step"]')?.textContent).toContain('Contact');
		expect(submit()).toBeTruthy();

		await userEvent.type(input('email'), 'a@b.c');
		await userEvent.click(submit());

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ email: 'a@b.c' });
	});
});

describe('a form with no view shows one step at a time, as its runtime walks them', () => {
	const noRecipeEngine = createFormEngine({ elements: schemaFormRegistrations });
	const steps = [
		contact,
		{ ...address, elements: [...address.elements, { $type: 'submit', id: 'send', name: 'send', label: 'Send' }] },
	];

	test('it shows only the current step, Enter moves to the next and Send submits both', async () => {
		const { onSubmit, input, submit, visible, config } = await mount(undefined, steps, noRecipeEngine);

		expect(config.view).toBeUndefined();
		await expect.poll(() => [visible('email'), visible('street')]).toEqual([true, false]);

		await userEvent.type(input('email'), 'a@b.c{Enter}');
		await expect.poll(() => [visible('email'), visible('street')]).toEqual([false, true]);
		expect(onSubmit).not.toHaveBeenCalled();

		await userEvent.type(input('street'), 'Main 1');
		await userEvent.click(submit());

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ email: 'a@b.c', street: 'Main 1' });
	});
});

describe('the wizard shell takes a surface', () => {
	test('an unpicked wizard stays frameless', async () => {
		const { host } = await mount({ $type: 'wizard' }, [contact, address]);

		const shell = host.querySelector<HTMLElement>('.se-stack-shell')!;
		expect(getComputedStyle(shell).borderTopWidth).toBe('0px');
		expect(getComputedStyle(shell).boxShadow).toBe('none');
	});

	test.each([
		['flat', '0px', true],
		['outlined', '1px', true],
		['elevated', '1px', false],
	])('surface %s frames the wizard as it frames a card', async (surface, border, noShadow) => {
		const { host } = await mount({ $type: 'wizard', shell: { appearance: { surface } } }, [contact, address]);

		const shell = host.querySelector<HTMLElement>('.se-stack-shell')!;
		expect(shell.getAttribute('data-se-surface')).toBe(surface);
		expect(getComputedStyle(shell).borderTopWidth).toBe(border);
		expect(getComputedStyle(shell).boxShadow === 'none').toBe(noShadow);
	});
});
