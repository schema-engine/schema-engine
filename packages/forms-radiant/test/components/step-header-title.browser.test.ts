import { afterEach, expect, test } from 'vitest';
import { getByRole } from '@testing-library/dom';
import * as z from 'zod/mini';
import { StepHeaderConfigSchema } from '@schema-engine/forms/recipes/built-in';
import '@ecopages/radiant-ui/styles.css';
import '@/components/blocks/wizard-blocks.css';
import { StepHeaderElement } from '@/components/blocks/step-header';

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
