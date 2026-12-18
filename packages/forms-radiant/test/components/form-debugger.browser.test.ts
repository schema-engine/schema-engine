import { afterEach, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@schema-engine/forms';
import { createRoot } from '@ecopages/jsx/client';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormDebugger } from '@/debugger';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { CardRecipe, WizardRecipe } from '@/recipes';

afterEach(() => document.body.replaceChildren());

const engine = createRadiantFormEngine({
	elements: schemaFormRegistrations,
	recipes: [CardRecipe, WizardRecipe],
});

test('the debugger follows the current step and reads the form title from the instance context', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({
		id: 'debugged',
		title: 'Debugged form',
		view: { $type: 'wizard' },
		steps: [
			{ id: 'one', title: 'One', elements: [] },
			{ id: 'two', title: 'Two', elements: [] },
		],
	});
	createRoot(host).render(FormRenderer({ config, engine, children: FormDebugger({ defaultOpen: true }) }));
	await expect.poll(() => host.querySelector('.se-form-debugger__title')?.textContent).toBe('Debugged form');
	await expect.poll(() => host.querySelector('.se-form-debugger__subtitle')?.textContent).toContain('Step 1 / 2');

	host.querySelector<HTMLButtonElement>('.se-form-debugger__nav > button:last-child')!.click();

	await expect.poll(() => host.querySelector('.se-form-debugger__subtitle')?.textContent).toContain('Step 2 / 2');
});

const shout = defineDerivation({
	$type: 'shout',
	metadata: { name: 'Shout' },
	schema: z.strictObject({}),
	input: z.strictObject({ text: z.string() }),
	output: z.string(),
	derive: ({ inputs }) => {
		if (inputs.text === 'boom') throw new Error('secret-detail');
		return inputs.text.toUpperCase();
	},
});

const derivedEngine = createRadiantFormEngine({
	elements: schemaFormRegistrations,
	recipes: [CardRecipe, WizardRecipe],
	derivations: [shout],
});

function renderDerived(debugger_: ReturnType<typeof FormDebugger>) {
	const host = document.createElement('div');
	document.body.append(host);
	const config = derivedEngine.validateForm({
		id: 'debugged-derived',
		derivations: [{ $type: 'shout', id: 'loud', inputs: { text: 'name' } }],
		steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'input', id: 'name', name: 'name', label: 'Name' }] }],
	});
	createRoot(host).render(FormRenderer({ config, engine: derivedEngine, children: debugger_ }));
	return host;
}

const derivedText = (host: HTMLElement) => host.querySelector('[data-testid="form-debugger-derived"]')?.textContent;

test('the debugger lists each derivation with its status, follows the values and never shows a value', async () => {
	const host = renderDerived(FormDebugger({ defaultOpen: true }));
	await expect.poll(() => derivedText(host)).toContain('loud');
	expect(derivedText(host)).toContain('idle (absent)');

	const input = host.querySelector('input')!;
	input.value = 'hello';
	input.dispatchEvent(new Event('input', { bubbles: true }));
	await expect.poll(() => derivedText(host)).toContain('ready');
	expect(derivedText(host)).not.toContain('HELLO');

	input.value = 'boom';
	input.dispatchEvent(new Event('input', { bubbles: true }));
	await expect.poll(() => derivedText(host)).toContain('derivationFailed');
	expect(derivedText(host)).not.toContain('secret-detail');
});

test('the debugger has no derived section when showDerived is off', async () => {
	const host = renderDerived(FormDebugger({ defaultOpen: true, showDerived: false }));
	await expect.poll(() => host.querySelector('.se-form-debugger__title')).not.toBeNull();
	expect(derivedText(host)).toBeUndefined();
});
