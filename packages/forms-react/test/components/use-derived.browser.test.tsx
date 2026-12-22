import { useEffect } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { render, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, defineDerivation } from '@schema-engine/forms';
import { useDerived, useFormContext } from '@/hooks/form-state';
import { useFormRuntime } from '@/hooks';
import { FormEngineProvider } from '@/components/form-engine-provider';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { NumberElementRegistration } from '@/components/schema-engine/forms/inputs/form-number.registration';

const releases: Array<() => void> = [];

const yearsLeft = defineDerivation({
	$type: 'years-left',
	metadata: { name: 'Years left' },
	schema: z.strictObject({}),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	derive: ({ inputs }) => 65 - inputs.age,
});

const nickname = defineDerivation({
	$type: 'nickname',
	metadata: { name: 'Nickname' },
	schema: z.strictObject({}),
	input: z.strictObject({ name: z.string().check(z.minLength(1)) }),
	output: z.string(),
	async: true,
	derive: ({ inputs }) =>
		new Promise<string>((resolve) => {
			releases.push(() => resolve(inputs.name.slice(0, 3)));
		}),
});

let greetings = 0;

/** Fails the first time it is asked. */
const greeting = defineDerivation({
	$type: 'greeting',
	metadata: { name: 'Greeting' },
	schema: z.strictObject({}),
	input: z.strictObject({}),
	output: z.string(),
	async: true,
	derive: async () => {
		greetings += 1;
		if (greetings === 1) throw new Error('down');
		return 'hello';
	},
});

const engine = createFormEngine({
	elements: [InputElementRegistration, NumberElementRegistration],
	derivations: [yearsLeft, nickname, greeting],
});

function TryAgain({ id }: { id: string }) {
	const runtime = useFormRuntime();
	return (
		<button type="button" onClick={() => runtime.retryDerived?.(id)}>
			Try again
		</button>
	);
}

/** What a component outside the fields reads of a derivation. */
function Summary({ id }: { id: string }) {
	const result = useDerived(id);
	return (
		<output data-testid={id}>
			{result ? `${result.status} ${'value' in result ? String(result.value) : ''}` : 'none'}
		</output>
	);
}

const renders = { count: 0 };

/** Counts the renders of a component that reads a derivation, to show a read does not render again for nothing. */
function Counted({ id }: { id: string }) {
	useDerived(id);
	useEffect(() => {
		renders.count += 1;
	});
	return null;
}

function Writer() {
	const { setValue } = useFormContext();
	return (
		<button type="button" onClick={() => setValue('other', 'x')}>
			Other
		</button>
	);
}

function SetAge() {
	const { setValue } = useFormContext();
	return (
		<button type="button" onClick={() => setValue('age', 50)}>
			Fifty
		</button>
	);
}

let formNumber = 0;

function renderForm() {
	formNumber += 1;
	renders.count = 0;
	releases.length = 0;
	const config = engine.validateForm({
		id: `use-derived-${formNumber}`,
		derivations: [
			{ $type: 'years-left', id: 'years', inputs: { age: 'age' } },
			{ $type: 'nickname', id: 'nick', inputs: { name: 'name' } },
		],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'number', id: 'age', name: 'age', label: 'Age' },
					{ $type: 'input', id: 'name', name: 'name', label: 'Name' },
					{ $type: 'input', id: 'other', name: 'other', label: 'Other' },
				],
			},
		],
	});
	render(
		<FormRenderer config={config} engine={engine}>
			<Summary id="years" />
			<Summary id="nick" />
			<Summary id="missing" />
			<Counted id="years" />
			<Writer />
		</FormRenderer>,
	);
}

test('follows a derivation as the values it reads change, and answers undefined for an id the form lacks', async () => {
	renderForm();
	await expect.element(screen.getByTestId('missing')).toHaveTextContent('none');
	await userEvent.type(screen.getByLabelText('Age'), '40');
	await expect.element(screen.getByTestId('years')).toHaveTextContent('ready 25');
	await userEvent.clear(screen.getByLabelText('Age'));
	await userEvent.type(screen.getByLabelText('Age'), '50');
	await expect.element(screen.getByTestId('years')).toHaveTextContent('ready 15');
});

test('follows a result that settles later, with no change of the values', async () => {
	renderForm();
	await userEvent.type(screen.getByLabelText('Name'), 'Augusta');
	await expect.element(screen.getByTestId('nick')).toHaveTextContent('pending');
	await expect
		.poll(() => {
			releases.splice(0).forEach((release) => release());
			return screen.getByTestId('nick').textContent;
		})
		.toBe('ready Aug');
});

test('does not render again for a change the derivation does not read', async () => {
	renderForm();
	await userEvent.type(screen.getByLabelText('Age'), '40');
	await expect.element(screen.getByTestId('years')).toHaveTextContent('ready 25');
	const before = renders.count;
	await userEvent.click(screen.getByRole('button', { name: 'Other' }));
	await userEvent.type(screen.getByLabelText('Name'), 'a');
	await expect.element(screen.getByLabelText('Name')).toHaveValue('a');
	expect(renders.count).toBe(before);
});

test('a server render and the client that hydrates it show the same result', async () => {
	formNumber += 1;
	const config = engine.validateForm({
		id: `use-derived-ssr-${formNumber}`,
		derivations: [{ $type: 'years-left', id: 'years', inputs: { age: 'age' } }],
		steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'number', id: 'age', name: 'age', label: 'Age' }] }],
	});
	const form = (
		<FormEngineProvider engine={engine}>
			<FormRenderer config={config} engine={engine} defaultValues={{ age: 40 }}>
				<Summary id="years" />
				<SetAge />
			</FormRenderer>
		</FormEngineProvider>
	);
	const host = document.createElement('div');
	host.innerHTML = renderToString(form);
	document.body.append(host);
	expect(host.querySelector('[data-testid="years"]')?.textContent).toBe('ready 25');
	const recoverable: unknown[] = [];
	const root = hydrateRoot(host, form, { onRecoverableError: (error) => recoverable.push(error) });
	await expect.poll(() => host.querySelector('input[name="age"]')).not.toBeNull();
	await userEvent.click(within(host).getByRole('button', { name: 'Fifty' }));
	await expect.poll(() => host.querySelector('[data-testid="years"]')?.textContent).toBe('ready 15');
	expect(recoverable).toEqual([]);
	root.unmount();
	host.remove();
});

test('a control asks a failed derivation again through the runtime, keeping what was typed', async () => {
	formNumber += 1;
	const config = engine.validateForm({
		id: `use-derived-retry-${formNumber}`,
		derivations: [{ $type: 'greeting', id: 'greeting', inputs: {} }],
		steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'input', id: 'name', name: 'name', label: 'Name' }] }],
	});
	render(
		<FormRenderer config={config} engine={engine}>
			<Summary id="greeting" />
			<TryAgain id="greeting" />
		</FormRenderer>,
	);
	await userEvent.type(screen.getByLabelText('Name'), 'Ada');
	await expect.element(screen.getByTestId('greeting')).toHaveTextContent('error');

	await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

	await expect.element(screen.getByTestId('greeting')).toHaveTextContent('ready hello');
	await expect.element(screen.getByLabelText('Name')).toHaveValue('Ada');
});
