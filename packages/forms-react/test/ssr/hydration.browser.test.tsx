import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { renderToReadableStream, renderToString } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { LayoutThemeStyle } from '@/components/layout-theme-style';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { ArrayElementRegistration } from '@/components/schema-engine/forms/inputs/form-array-elements.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';

const engine = createFormEngine({
	elements: [InputElementRegistration, ArrayElementRegistration, SubmitButtonElementRegistration],
});

const config = engine.validateForm({
	id: 'hydration',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'full-name', name: 'fullName', label: 'Full name' },
				{
					$type: 'arrayElements',
					id: 'contacts',
					name: 'contacts',
					label: 'Contacts',
					elements: [
						{ $type: 'input', id: 'contact-email', name: 'email', label: 'Email' },
						{ $type: 'input', id: 'contact-note', name: 'note', label: 'Note' },
					],
				},
			],
		},
	],
});

const rows = (count: number) =>
	Array.from({ length: count }, (_, index) => ({ email: `row${index}@example.com`, note: '' }));
const form = (rowCount: number, onChange?: (values: Record<string, unknown>) => void) => (
	<FormRenderer
		engine={engine}
		config={config}
		defaultValues={{ fullName: 'Ada', contacts: rows(rowCount) }}
		onChange={onChange}
	/>
);

const hosts: HTMLElement[] = [];
afterEach(() => {
	for (const host of hosts.splice(0)) host.remove();
	vi.restoreAllMocks();
});

/** Server-renders `serverRows` rows and hydrates a client that renders `clientRows` into that markup. */
async function hydrate(serverRows: number, clientRows: number, onChange?: (values: Record<string, unknown>) => void) {
	const host = document.createElement('div');
	host.innerHTML = renderToString(form(serverRows));
	document.body.append(host);
	hosts.push(host);
	const adopted = [...host.querySelectorAll('input')];
	const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	await act(async () => {
		render(form(clientRows, onChange), { container: host, hydrate: true });
	});
	return { host, adopted, logged };
}

describe('hydration', () => {
	test('a form with defaults and array rows hydrates without a mismatch', async () => {
		const { host, adopted, logged } = await hydrate(2, 2);

		expect(logged).not.toHaveBeenCalled();
		const hydrated = [...host.querySelectorAll('input')];
		expect(hydrated).toHaveLength(adopted.length);
		hydrated.forEach((input, index) => expect(input).toBe(adopted[index]));
		expect([...host.querySelectorAll('input')].map((input) => input.value)).toEqual([
			'Ada',
			'row0@example.com',
			'',
			'row1@example.com',
			'',
		]);
	});

	test('the hydrated form is interactive: an edit reaches the form values', async () => {
		const onChange = vi.fn();
		const { host } = await hydrate(2, 2, onChange);
		const email = host.querySelectorAll<HTMLInputElement>('input')[1];

		fireEvent.change(email, { target: { value: 'edited@example.com' } });

		await waitFor(() =>
			expect(onChange).toHaveBeenCalledWith(
				expect.objectContaining({
					contacts: [expect.objectContaining({ email: 'edited@example.com' }), expect.anything()],
				}),
			),
		);
	});
});

describe('hydration from a snapshot', () => {
	/** What a visitor had typed when the server rendered the form again: a new name, a note and a second row. */
	const snapshot = {
		values: {
			fullName: 'Grace',
			contacts: [
				{ email: 'row0@example.com', note: 'typed' },
				{ email: 'added@example.com', note: '' },
			],
		},
		rowIds: { contacts: ['row-first', 'row-added'] },
	};
	const typedIn = (formConfig: typeof config) => (
		<FormRenderer
			engine={engine}
			config={formConfig}
			defaultValues={{ fullName: 'Ada', contacts: rows(1) }}
			snapshot={snapshot}
		/>
	);
	const typed = typedIn(config);

	/** Server-renders the typed form, streamed to its end, into a host on the page. */
	async function serverRender() {
		const stream = await renderToReadableStream(typed);
		await stream.allReady;
		const host = document.createElement('div');
		host.innerHTML = await new Response(stream).text();
		document.body.append(host);
		hosts.push(host);
		return host;
	}

	test('the server renders the values a visitor typed, and the client hydrates them with the rows they added', async () => {
		const host = await serverRender();
		const adopted = [...host.querySelectorAll('input')];
		expect(adopted.map((input) => input.value)).toEqual([
			'Grace',
			'row0@example.com',
			'typed',
			'added@example.com',
			'',
		]);
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

		await act(async () => {
			render(typed, { container: host, hydrate: true });
		});

		expect(hydrationErrors(logged.mock.calls)).toEqual([]);
		const hydrated = [...host.querySelectorAll('input')];
		hydrated.forEach((input, index) => expect(input).toBe(adopted[index]));
		expect(hydrated.map((input) => input.value)).toEqual([
			'Grace',
			'row0@example.com',
			'typed',
			'added@example.com',
			'',
		]);
	});

	test('a new config after hydration starts from the defaults, not from the snapshot of the first render', async () => {
		const host = await serverRender();
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const view = await act(async () => render(typed, { container: host, hydrate: true }));

		act(() => view.rerender(typedIn(engine.validateForm({ ...config, id: 'hydration-next' }))));

		expect([...host.querySelectorAll('input')].map((input) => input.value)).toEqual([
			'Ada',
			'row0@example.com',
			'',
		]);
	});
});

/**
 * The errors React logged while it hydrated.
 *
 * @remarks Leaves out React's warning that two renderers render the same context provider at once: the streaming server renderer and the client share this page, which a real server and client never do.
 */
const hydrationErrors = (calls: unknown[][]) =>
	calls.filter(([message]) => !String(message).startsWith('Detected multiple renderers'));

describe('hydration of forms under one LayoutThemeStyle', () => {
	test('two forms hydrate their one stylesheet without a mismatch', async () => {
		const page = () => (
			<LayoutThemeStyle layout={engine.getLayout()}>
				{form(1)}
				{form(1)}
			</LayoutThemeStyle>
		);
		const host = document.createElement('div');
		host.innerHTML = renderToString(page());
		document.body.append(host);
		hosts.push(host);
		const sheet = host.querySelector('style');
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		await act(async () => {
			render(page(), { container: host, hydrate: true });
		});

		expect(hydrationErrors(logged.mock.calls)).toEqual([]);
		expect(host.querySelectorAll('style')).toHaveLength(1);
		expect(host.querySelector('style')).toBe(sheet);
		expect(host.querySelectorAll('form')).toHaveLength(2);
	});
});
