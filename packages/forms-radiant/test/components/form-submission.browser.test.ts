import { afterEach, expect, test, vi } from 'vitest';
import { createRoot } from '@ecopages/jsx/client';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { CardRecipe, WizardRecipe } from '@/recipes';
import { fromProblemDetails } from '@schema-engine/forms/server-errors';
import { FORM_ROOT } from '@schema-engine/forms/state-container';
import type { FormSubmitContext } from '@/adapters/types';
import { testAction } from '../adapters/test-actions';

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

const order: string[] = [];
const engine = createRadiantFormEngine({
	elements: schemaFormRegistrations,
	recipes: [CardRecipe, WizardRecipe],
	actions: [
		testAction('submit', ['form_submit'], async () => ({ success: true })),
		testAction('track', ['form_submit_success', 'form_submit_complete'], async ({ trigger }) => {
			await new Promise((resolve) => setTimeout(resolve, 20));
			order.push(String(trigger));
			return { success: true };
		}),
	],
});

const alert = {
	$type: 'submission-alert',
	id: 'status',
	name: 'status',
	showOn: ['submitting', 'success', 'error'],
	submittingMessage: 'Sending',
	successMessage: 'Sent',
	errorMessage: 'Failed',
} as const;

function deferred() {
	let resolve!: () => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<void>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

async function mount(
	onSubmit: (values: unknown, context: FormSubmitContext) => Promise<void>,
	options: { actions?: boolean; steps?: number; autoDismiss?: number } = {},
) {
	const host = document.createElement('div');
	document.body.append(host);
	const steps = Array.from({ length: options.steps ?? 1 }, (_, index) => ({
		id: `step-${index}`,
		title: `Step ${index}`,
		elements: index === (options.steps ?? 1) - 1 ? [{ ...alert, autoDismiss: options.autoDismiss }] : [],
	}));
	const config = {
		id: 'submission-state',
		view: { $type: options.steps ? 'wizard' : 'card' },
		steps,
		...(options.actions ? { actions: [{ id: 'save', $type: 'submit', endpoint: '/save' }] } : {}),
	};
	createRoot(host).render(FormRenderer({ config: engine.validateForm(config), engine, onSubmit }));
	await expect.poll(() => host.querySelector('rui-form')).toBeTruthy();
	const form = host.querySelector('rui-form')!;
	const events: string[] = [];
	form.addEventListener('se-action-submit-start', () => events.push('start'));
	form.addEventListener('se-action-submit-complete', (event) =>
		events.push(`complete:${(event as CustomEvent).detail.succeeded}`),
	);
	await expect.poll(() => form.querySelector('button[type="submit"], .se-wizard-actions button')).toBeTruthy();
	return { host, form, events, submit: () => form.querySelector<HTMLButtonElement>('button[type="submit"]')! };
}

test('the submit button shows the submitting label and is disabled while onSubmit runs', async () => {
	const pending = deferred();
	const { submit, events } = await mount(() => pending.promise);
	expect(submit().disabled).toBe(false);

	submit().click();

	await expect.poll(() => submit().disabled).toBe(true);
	await expect.poll(() => submit().textContent?.trim()).toBe('Submitting...');
	pending.resolve();
	await expect.poll(() => submit().disabled).toBe(false);
	await expect.poll(() => submit().textContent?.trim()).toBe('Submit');
	await expect.poll(() => events).toEqual(['start', 'complete:true']);
});

test('the last step of a wizard shows the submitting state', async () => {
	const pending = deferred();
	const { host, submit, form } = await mount(() => pending.promise, { steps: 2 });
	expect(host.querySelector('se-wizard-actions')).toBeTruthy();

	form.querySelector<HTMLButtonElement>('.se-wizard-actions__forward button[type="button"]')!.click();
	await expect.poll(() => form.querySelector('button[type="submit"]')).toBeTruthy();
	submit().click();

	await expect.poll(() => submit().disabled).toBe(true);
	await expect.poll(() => submit().textContent?.trim()).toBe('Submitting...');
	pending.resolve();
	await expect.poll(() => submit().disabled).toBe(false);
});

test('the alert reports pending, then the real outcome of a resolved submission', async () => {
	const pending = deferred();
	const { host, submit } = await mount(() => pending.promise);

	submit().click();

	await expect.poll(() => host.querySelector('se-submission-alert')?.textContent).toContain('Sending');
	pending.resolve();
	await expect.poll(() => host.querySelector('se-submission-alert')?.textContent).toContain('Sent');
});

test('the alert reports an error for a rejected submission with no text and never reports success', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const pending = deferred();
	const { host, submit, events } = await mount(() => pending.promise);
	const alertElement = host.querySelector('se-submission-alert')!;
	const seen: string[] = [];
	new MutationObserver(() => seen.push(alertElement.textContent ?? '')).observe(alertElement, {
		childList: true,
		subtree: true,
		characterData: true,
	});

	submit().click();
	await expect.poll(() => alertElement.textContent).toContain('Sending');
	pending.reject(new Error());

	await expect.poll(() => alertElement.textContent).toContain('Failed');
	await expect.poll(() => events).toEqual(['start', 'complete:false']);
	expect(seen.some((text) => text.includes('Sent'))).toBe(false);
});

test("the alert shows the server's answer about the form, not the alert's errorMessage or the rejection's text", async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const { host, submit } = await mount(async (_values, { setServerErrors }) => {
		setServerErrors(fromProblemDetails({ status: 429, detail: 'Too many tries, wait a minute' }));
		throw new Error('HTTP 429');
	});
	const alertElement = host.querySelector('se-submission-alert')!;

	submit().click();

	await expect.poll(() => alertElement.textContent).toContain('Too many tries, wait a minute');
	expect(alertElement.textContent).not.toContain('Failed');
	expect(alertElement.textContent).not.toContain('HTTP 429');
});

test('the alert lists each of several answers the server gave the form', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const { host, submit } = await mount(async (_values, { setServerErrors }) => {
		setServerErrors({ [FORM_ROOT]: [{ message: 'The form is closed' }, { message: 'Try again tomorrow' }] });
		throw new Error('HTTP 410');
	});

	submit().click();

	await expect
		.poll(() => [...host.querySelectorAll('se-submission-alert li')].map((item) => item.textContent))
		.toEqual(['The form is closed', 'Try again tomorrow']);
});

test("a later failure with no text shows the alert's errorMessage, not the earlier server answer", async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	let attempt = 0;
	const { host, submit } = await mount(async (_values, { setServerErrors }) => {
		attempt += 1;
		if (attempt === 1) setServerErrors({ [FORM_ROOT]: { message: 'Too many tries' } });
		throw new Error();
	});
	const alertElement = host.querySelector('se-submission-alert')!;

	submit().click();
	await expect.poll(() => alertElement.textContent).toContain('Too many tries');
	await expect.poll(() => submit().disabled).toBe(false);
	submit().click();

	await expect.poll(() => attempt).toBe(2);
	await expect.poll(() => alertElement.textContent).toContain('Failed');
	expect(alertElement.textContent).not.toContain('Too many tries');
});

test("the alert words a failure through the form's formatter, else shows the failure's own text", async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const config = engine.validateForm({
		id: 'formatted-failure',
		view: { $type: 'card' },
		steps: [{ id: 'main', title: 'Main', elements: [alert] }],
	});
	const onSubmit = async () => {
		throw new Error('The server said no');
	};
	const failWith = async (formatIssue?: (issue: { type: string }, field: { path: string }) => string) => {
		const host = document.createElement('div');
		document.body.append(host);
		createRoot(host).render(FormRenderer({ config, engine, onSubmit, formatIssue }));
		await expect.poll(() => host.querySelector('rui-form button[type="submit"]')).toBeTruthy();
		host.querySelector<HTMLButtonElement>('rui-form button[type="submit"]')!.click();
		return () => host.querySelector('se-submission-alert')?.textContent;
	};

	await expect
		.poll(await failWith((issue, { path }) => `${path}: ${issue.type}`))
		.toContain(`${FORM_ROOT}: callbackFailed`);
	await expect.poll(await failWith()).toContain('The server said no');
});

test('with autoDismiss the success alert hides by itself', async () => {
	const { host, submit } = await mount(async () => {}, { autoDismiss: 1 });
	const alertElement = host.querySelector('se-submission-alert')!;
	const seen: string[] = [];
	new MutationObserver(() => seen.push(alertElement.textContent ?? '')).observe(alertElement, {
		childList: true,
		subtree: true,
		characterData: true,
	});

	submit().click();

	await expect.poll(() => seen.some((text) => text.includes('Sent'))).toBe(true);
	await expect.poll(() => alertElement.textContent).toBe('');
});

test('with autoDismiss only the success alert schedules its dismissal, never the submitting or error alert', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const timers = vi.spyOn(globalThis, 'setTimeout');
	const dismissals = () => timers.mock.calls.filter(([, delay]) => delay === 4321).length;
	let outcome = deferred();
	const { host, submit } = await mount(() => outcome.promise, { autoDismiss: 4321 });
	const alertElement = host.querySelector('se-submission-alert')!;

	submit().click();
	await expect.poll(() => alertElement.textContent).toContain('Sending');
	outcome.reject(new Error());
	await expect.poll(() => alertElement.textContent).toContain('Failed');
	expect(dismissals()).toBe(0);

	outcome = deferred();
	submit().click();
	await expect.poll(() => alertElement.textContent).toContain('Sending');
	outcome.resolve();
	await expect.poll(() => alertElement.textContent).toContain('Sent');
	expect(dismissals()).toBe(1);
});

test('se-action-submit-complete carries the failure of a rejected onSubmit', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const failure = new Error('500');
	const { form, submit } = await mount(async () => {
		throw failure;
	});
	const details: unknown[] = [];
	form.addEventListener('se-action-submit-complete', (event) => details.push((event as CustomEvent).detail));

	submit().click();

	await expect.poll(() => details).toHaveLength(1);
	expect(details[0]).toMatchObject({
		succeeded: false,
		failures: [{ type: 'callbackFailed', source: 'submission', message: failure.message }],
	});
});

test('start and complete events also fire when submit actions are configured', async () => {
	const { submit, events } = await mount(async () => {}, { actions: true });

	submit().click();

	await expect.poll(() => events).toEqual(['start', 'complete:true']);
});

test('onSubmit runs once through the instance and the renderer element has no onSubmit property', async () => {
	const onSubmit = vi.fn(async () => {});
	const { host, submit, events } = await mount(onSubmit);

	submit().click();

	await expect.poll(() => events).toEqual(['start', 'complete:true']);
	expect(onSubmit).toHaveBeenCalledOnce();
	expect('onSubmit' in host.querySelector('se-form-renderer')!).toBe(false);
});

test('a native submission navigates after the success and complete actions have run', async () => {
	order.length = 0;
	const host = document.createElement('div');
	document.body.append(host);
	const config = {
		id: 'native',
		view: { $type: 'card' },
		steps: [{ id: 'main', title: 'Main', elements: [] }],
		actions: [{ id: 'tracked', $type: 'track' }],
	};
	createRoot(host).render(FormRenderer({ config: engine.validateForm(config), engine }));
	const form = await vi.waitFor(() => host.querySelector('rui-form')!);
	form.setAttribute('method', 'post');
	await expect.poll(() => form.querySelector('button[type="submit"]')).toBeTruthy();
	const native = form.querySelector<HTMLFormElement>('form[data-ref="form"]')!;
	native.submit = () => order.push('native');

	form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();

	await expect.poll(() => order).toEqual(['form_submit_success', 'form_submit_complete', 'native']);
});

test('a second submit while the first runs is dropped and does not lose the native post of the first', async () => {
	order.length = 0;
	const host = document.createElement('div');
	document.body.append(host);
	const config = {
		id: 'native-twice',
		view: { $type: 'card' },
		steps: [{ id: 'main', title: 'Main', elements: [] }],
		actions: [{ id: 'tracked', $type: 'track' }],
	};
	createRoot(host).render(FormRenderer({ config: engine.validateForm(config), engine }));
	const form = await vi.waitFor(() => host.querySelector('rui-form')!);
	form.setAttribute('method', 'post');
	await expect.poll(() => form.querySelector('button[type="submit"]')).toBeTruthy();
	const native = form.querySelector<HTMLFormElement>('form[data-ref="form"]')!;
	native.submit = () => order.push('native');

	native.requestSubmit();
	native.requestSubmit();

	await expect.poll(() => order).toEqual(['form_submit_success', 'form_submit_complete', 'native']);
	await new Promise((resolve) => setTimeout(resolve, 100));
	expect(order.filter((entry) => entry === 'native')).toHaveLength(1);
});
