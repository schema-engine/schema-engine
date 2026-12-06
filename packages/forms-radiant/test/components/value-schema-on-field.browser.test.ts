import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createRoot } from '@ecopages/jsx/client';
import type { FormIssueFormatter } from '@schema-engine/forms/state-container';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

afterEach(() => document.body.replaceChildren());

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
const MESSAGE = 'Vollständig ausfüllen: 00/00';

/** A host's catalog entry for the value schema's issue, which carries no message of its own to win over it. */
const formatIssue: FormIssueFormatter = (issue) =>
	issue.type === 'valueMismatch' ? `Vollständig ausfüllen: ${String(issue.params?.mask)}` : '';

async function mount(validationMode: 'onBlur' | 'onSubmit') {
	const host = document.createElement('div');
	document.body.append(host);
	const onSubmit = vi.fn();
	const config = engine.validateForm({
		id: 'pay',
		validationMode,
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ $type: 'masked-input', id: 'expiry', name: 'expiry', label: 'Expiry', mask: '00/00' }],
			},
		],
	});
	createRoot(host).render(FormRenderer({ config, engine, onSubmit, formatIssue }));
	await expect.poll(() => host.querySelector('se-masked-input input')).toBeTruthy();
	return { host, onSubmit, input: host.querySelector<HTMLInputElement>('se-masked-input input')! };
}

/** The text of the field error the input is described by, if any. */
const describedError = (input: HTMLInputElement): string | undefined =>
	(input.getAttribute('aria-describedby') ?? '')
		.split(' ')
		.map((id) => document.getElementById(id)?.textContent)
		.find((text) => text === MESSAGE);

test("a half-filled masked input shows the formatter's text for the contract error and aria-invalid once it is left", async () => {
	const { input } = await mount('onBlur');

	await userEvent.type(input, '12');
	await userEvent.tab();

	await expect.poll(() => input.getAttribute('aria-invalid')).toBe('true');
	await expect.poll(() => describedError(input)).toBe(MESSAGE);
});

test('a half-filled masked input blocks the submit at its field, which takes focus', async () => {
	const { host, input, onSubmit } = await mount('onSubmit');

	await userEvent.type(input, '12');
	input.blur();
	host.querySelector('form')!.requestSubmit();

	await expect.poll(() => input.getAttribute('aria-invalid')).toBe('true');
	await expect.poll(() => describedError(input)).toBe(MESSAGE);
	await expect.poll(() => document.activeElement).toBe(input);
	expect(onSubmit).not.toHaveBeenCalled();

	await userEvent.type(input, '34');
	host.querySelector('form')!.requestSubmit();

	await expect.poll(() => onSubmit.mock.calls[0]?.[0]).toEqual({ expiry: '12/34' });
	expect(input.getAttribute('aria-invalid')).toBe('false');
});
