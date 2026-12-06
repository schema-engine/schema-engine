import { afterEach, describe, expect, test } from 'vitest';
import { getByRole } from '@testing-library/dom';
import { createRoot } from '@ecopages/jsx/client';
import * as z from 'zod/mini';
import { StepHeaderConfigSchema } from '@schema-engine/forms/recipes/built-in';
import '@ecopages/radiant-ui/styles.css';
import '@/index.css';
import { StepHeaderElement } from '@/components/blocks/step-header';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { radiantRecipes } from '@/recipes';

afterEach(() => document.body.replaceChildren());

async function mountHeader(slotConfig: Record<string, unknown>) {
	const element = new StepHeaderElement();
	element.meta = { id: 'title', steps: [{ id: 'one', title: 'One', description: 'First step' }] };
	element.slotConfig = z.parse(StepHeaderConfigSchema, slotConfig);
	document.body.append(element);
	await expect.poll(() => element.querySelector('.se-step-header')).toBeTruthy();
	return element.querySelector<HTMLElement>('.se-step-header')!;
}

test('showTitle false keeps the title as the heading name but hides it visually', async () => {
	const header = await mountHeader({ showTitle: false });
	const title = getByRole(header, 'heading', { name: 'One' });
	const style = getComputedStyle(title);

	expect(style.position).toBe('absolute');
	expect(title.getBoundingClientRect().width).toBe(1);
	expect(style.clipPath).toBe('inset(50%)');
	expect(getComputedStyle(header.querySelector('.rui-heading__description')!).marginTop).toBe('0px');
});

test('the title is visible by default', async () => {
	const header = await mountHeader({});
	const title = getByRole(header, 'heading', { name: 'One' });

	expect(getComputedStyle(title).position).not.toBe('absolute');
	expect(title.getBoundingClientRect().width).toBeGreaterThan(1);
});

describe('a header that shows only a hidden title leaves no band in the shell', () => {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations, recipes: [...radiantRecipes] });

	async function mountForm($type: string, header: Record<string, unknown>) {
		const host = document.createElement('div');
		document.body.append(host);
		const config = engine.validateForm({
			id: 'hidden-header',
			view: { $type, header },
			steps: [
				{ id: 'one', title: 'One', elements: [{ $type: 'input', id: 'a', name: 'a', label: 'A' }] },
				{ id: 'two', title: 'Two', elements: [{ $type: 'input', id: 'b', name: 'b', label: 'B' }] },
			],
		});
		createRoot(host).render(FormRenderer({ config, engine }));
		await expect.poll(() => host.querySelector('.se-step-header')).toBeTruthy();
		return host;
	}

	const top = (element: Element | null) => element!.getBoundingClientRect().top;

	test('a card starts with its content section', async () => {
		const host = await mountForm('card-wizard', { showTitle: false, showStepCounter: false });

		expect(getByRole(host, 'heading', { name: 'One' })).toBeTruthy();
		const card = host.querySelector('.card-shell__card')!;
		const border = Number.parseFloat(getComputedStyle(card).borderTopWidth);
		expect(top(host.querySelector('.card-shell__content'))).toBe(top(card) + border);
	});

	test('a wizard starts with its progress', async () => {
		const host = await mountForm('wizard', { showTitle: false });

		expect(getByRole(host, 'heading', { name: 'One' })).toBeTruthy();
		const stack = host.querySelector('.se-stack-shell')!;
		const padding = Number.parseFloat(getComputedStyle(stack).paddingTop);
		expect(top(host.querySelector('.se-stack-shell__progress'))).toBe(top(stack) + padding);
	});

	test('a card whose header renders nothing starts with its content section', async () => {
		const host = document.createElement('div');
		document.body.append(host);
		const config = engine.validateForm({
			id: 'empty-header',
			view: { $type: 'card', header: { showDescription: false } },
			steps: [
				{
					id: 'one',
					title: '',
					description: 'Only a description',
					elements: [{ $type: 'input', id: 'a', name: 'a', label: 'A' }],
				},
			],
		});
		createRoot(host).render(FormRenderer({ config, engine }));
		await expect.poll(() => host.querySelector('input[name="a"]')).toBeTruthy();

		expect(host.querySelector('.se-step-header')).toBeNull();
		const card = host.querySelector('.card-shell__card')!;
		const border = Number.parseFloat(getComputedStyle(card).borderTopWidth);
		expect(top(host.querySelector('.card-shell__content'))).toBe(top(card) + border);
	});

	test('a card keeps its header section while the counter is shown', async () => {
		const host = await mountForm('card-wizard', { showTitle: false, showStepCounter: true });

		const card = host.querySelector('.card-shell__card')!;
		expect(top(host.querySelector('.card-shell__content'))).toBeGreaterThan(top(card) + 1);
	});
});
