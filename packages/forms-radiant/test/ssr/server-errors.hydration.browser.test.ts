import '@ecopages/radiant/client/install-hydrator';
import { userEvent } from 'vitest/browser';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer';
import { AUTHORED_ERROR, createServerErrorsTestEngine } from './server-errors-engine';
import { containerOf, fieldOf } from '../components/mount-field';

async function mountRefusedForm(authoredError?: string) {
	const app = document.createElement('div');
	app.innerHTML = inject(authoredError === undefined ? 'ssrServerErrorsHtml' : 'ssrAuthoredErrorHtml');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createServerErrorsTestEngine(authoredError);
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = app.querySelector<HTMLElement>('rui-form')!;
	await expect.poll(() => new FormController(form).container).toBeTruthy();
	return { app, container: containerOf(form) };
}

const errorRegion = (field: HTMLElement) => field.querySelector<HTMLElement>('[data-rui-field-error]')!;
const control = (field: HTMLElement) => field.querySelector<HTMLInputElement>('input')!;

test('after hydration the printed error is the container server error, and editing the field clears it', async () => {
	const { app, container } = await mountRefusedForm();
	const email = fieldOf(app, 'email');

	expect(container.getSnapshot().errors.email).toMatchObject({ source: 'server', type: 'taken' });
	expect(container.getSnapshot().errors['contacts.0.phone']).toMatchObject({ source: 'server', type: 'format' });
	expect(container.getSnapshot().values).toMatchObject({ email: 'ada@example.com', name: 'Ada' });
	expect(errorRegion(email).textContent).toBe('That email is taken');
	expect(errorRegion(email).hidden).toBe(false);
	expect(control(email).getAttribute('aria-invalid')).toBe('true');

	await userEvent.fill(control(email), 'grace@example.com');

	await expect.poll(() => container.getSnapshot().errors.email).toBeUndefined();
	await expect.poll(() => control(email).getAttribute('aria-invalid')).not.toBe('true');
	await expect.poll(() => errorRegion(email).hidden || errorRegion(email).textContent === '').toBe(true);
	expect(container.getSnapshot().errors['contacts.0.phone']).toMatchObject({ source: 'server' });
});

test('an authored field error survives hydration and an edit that clears the server error', async () => {
	const { app, container } = await mountRefusedForm(AUTHORED_ERROR);
	const email = fieldOf(app, 'email');

	expect(container.getSnapshot().errors.email).toMatchObject({ source: 'server', type: 'taken' });
	expect(errorRegion(email).textContent).toBe(AUTHORED_ERROR);
	expect(control(email).getAttribute('aria-invalid')).toBe('true');

	await userEvent.fill(control(email), 'grace@example.com');
	await expect.poll(() => container.getSnapshot().errors.email).toBeUndefined();
	expect(errorRegion(email).textContent).toBe(AUTHORED_ERROR);
	expect(control(email).getAttribute('aria-invalid')).toBe('true');
});
