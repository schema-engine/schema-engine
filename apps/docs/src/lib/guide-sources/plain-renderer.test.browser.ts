import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { FormRuntime } from '@schema-engine/forms';
import { engine } from './engine';
import { renderForm } from './plain-renderer';

const runtimes = vi.hoisted((): unknown[] => []);

/** Keeps the runtime the renderer creates, so a test can listen to the container the renderer reports to. */
vi.mock('@schema-engine/forms', async (importOriginal) => {
	const forms = await importOriginal<typeof import('@schema-engine/forms')>();
	return {
		...forms,
		createFormRuntime: (...args: Parameters<typeof forms.createFormRuntime>) => {
			const runtime = forms.createFormRuntime(...args);
			runtimes.push(runtime);
			return runtime;
		},
	};
});

afterEach(() => {
	document.body.replaceChildren();
	runtimes.length = 0;
});

const alerts = () => [...document.querySelectorAll('[role="alert"]')].map((alert) => alert.textContent);

const signup = engine.defineForm({
	id: 'signup',
	steps: [
		{
			id: 'main',
			title: 'Sign up',
			elements: [
				{
					$type: 'input',
					id: 'name',
					name: 'name',
					label: 'Name',
					rules: [{ $type: 'required', message: 'Enter your name' }],
				},
				{
					$type: 'input',
					id: 'email',
					name: 'email',
					label: 'Email',
					rules: [{ $type: 'required', message: 'Enter your email' }],
				},
			],
		},
	],
});

test('an invalid submit shows the issue of each field and focuses the first, and a valid one hands over the values', async () => {
	const onSubmit = vi.fn();
	renderForm(engine, signup, document.body, onSubmit);
	const name = document.querySelector<HTMLInputElement>('[name="name"]')!;
	const email = document.querySelector<HTMLInputElement>('[name="email"]')!;

	await userEvent.click(document.querySelector('button')!);
	await expect.poll(alerts).toEqual(['Enter your name', 'Enter your email']);
	expect(document.activeElement).toBe(name);
	expect(onSubmit).not.toHaveBeenCalled();

	await userEvent.type(name, 'Ada');
	await userEvent.type(email, 'ada@example.com');
	await userEvent.click(document.querySelector('button')!);
	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	expect(onSubmit.mock.calls[0]![0]).toEqual({ name: 'Ada', email: 'ada@example.com' });
	expect(alerts()).toEqual(['', '']);
});

test('the focus the form moves to the first invalid field is the program, and the user clicking in is the user', async () => {
	renderForm(engine, signup, document.body, vi.fn());
	const { container } = runtimes[0] as FormRuntime;
	const sources: string[] = [];
	container.subscribeFieldEvents((event) => {
		if (event.type === 'focus') sources.push(`${event.path}:${event.source}`);
	});

	await userEvent.click(document.querySelector('button')!);
	await expect.poll(() => sources).toEqual(['name:program']);

	await userEvent.click(document.querySelector('[name="email"]')!);
	expect(sources).toEqual(['name:program', 'email:user']);
});

test('a window focus loss is not a leave, and coming back is the same visit', async () => {
	renderForm(engine, signup, document.body, vi.fn());
	const { container } = runtimes[0] as FormRuntime;
	const events: string[] = [];
	container.subscribeFieldEvents((event) => events.push(`${event.type}:${event.path}`));
	const name = document.querySelector<HTMLInputElement>('[name="name"]')!;

	await userEvent.type(name, 'Ada');
	name.dispatchEvent(new FocusEvent('blur', { relatedTarget: null }));
	expect(document.activeElement, 'the browser keeps the control active when the window loses focus').toBe(name);
	name.dispatchEvent(new FocusEvent('focus'));

	expect(container.getFocusedPath()).toBe('name');
	expect(container.getSnapshot().touched).toEqual({});
	expect(events).toEqual(['focus:name']);

	await userEvent.click(document.querySelector('[name="email"]')!);
	expect(events).toEqual(['focus:name', 'commit:name', 'focus:email']);
});

test('the cleanup removes the form', () => {
	const stop = renderForm(engine, signup, document.body, () => {});
	expect(document.querySelector('form')).not.toBeNull();
	stop();
	expect(document.querySelector('form')).toBeNull();
});
