import { StrictMode, Suspense, startTransition, use, useEffect, useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import {
	BaseStaticSchema,
	createFormEngine,
	defineStatic,
	type FormRuntime,
	type NormalizedFormConfig,
} from '@schema-engine/forms';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormRuntime } from '@/hooks';

let answer: Promise<void>;
let release: () => void;
let slowRenders = 0;

function hold() {
	answer = new Promise((resolve) => {
		release = resolve;
	});
}

const late = defineStatic({
	$type: 'late',
	metadata: { name: 'Late', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('late') }),
	render: function Late() {
		use(answer);
		return <p>Arrived</p>;
	},
});

/** Takes longer to render than React's time slice, so a concurrent render of several gives the browser a turn between them. */
const slow = defineStatic({
	$type: 'slow',
	metadata: { name: 'Slow', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('slow') }),
	render: function Slow() {
		slowRenders += 1;
		const until = performance.now() + 12;
		while (performance.now() < until);
		return <p>Slow</p>;
	},
});

const engine = createFormEngine({ elements: [InputElementRegistration, late, slow] });
const city = { $type: 'input', id: 'city', name: 'city', label: 'City' };
const pace = { $type: 'input', id: 'pace', name: 'pace', label: 'Pace' };
const formOf = (validationMode: 'onBlur' | 'onSubmit', ...elements: Array<Record<string, unknown>>) =>
	engine.validateForm({
		id: 'trip',
		validationMode,
		steps: [{ id: 'main', title: 'Trip', elements }],
	} as Parameters<typeof engine.validateForm>[0]);
const form = (...elements: Array<Record<string, unknown>>) => formOf('onBlur', ...elements);

let show: (config: NormalizedFormConfig) => void;
let runtime: FormRuntime;

function Runtime() {
	const current = useFormRuntime();
	useEffect(() => {
		runtime = current;
	}, [current]);
	return null;
}

function Page({ first, onChange }: { first: NormalizedFormConfig; onChange?: (values: unknown) => void }) {
	const [config, setConfig] = useState(first);
	useEffect(() => {
		show = setConfig;
	}, []);
	return (
		<Suspense fallback={<p>Waiting</p>}>
			<FormRenderer engine={engine} config={config} onChange={onChange}>
				<Runtime />
			</FormRenderer>
		</Suspense>
	);
}

const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });

describe.each([{ strict: true }, { strict: false }])('a render of a new config (StrictMode $strict)', ({ strict }) => {
	const open = (first: NormalizedFormConfig, onChange?: (values: unknown) => void) => {
		const page = <Page first={first} onChange={onChange} />;
		render(strict ? <StrictMode>{page}</StrictMode> : page);
	};

	test('that is thrown away leaves the form on screen working, and the next one starts from it', async () => {
		hold();
		const onChange = vi.fn();
		open(form(city), onChange);
		const input = field('City');
		await userEvent.click(input);
		await userEvent.keyboard('Li');

		await act(async () => startTransition(() => show(form(city, { $type: 'late', id: 'late' }))));
		await userEvent.keyboard('sb');
		expect(onChange).toHaveBeenLastCalledWith({ city: 'Lisb' });
		await act(async () => startTransition(() => show(form(pace, city))));

		expect(field('Pace')).toBeVisible();
		expect(field('City')).toBe(input);
		expect(document.activeElement).toBe(input);
		await userEvent.keyboard('on');
		expect(input).toHaveValue('Lisbon');
		expect(onChange).toHaveBeenLastCalledWith({ city: 'Lisbon' });
	});

	test('that waits for data takes what was typed meanwhile once it is on screen', async () => {
		hold();
		const onChange = vi.fn();
		open(form(city), onChange);
		const input = field('City');
		await userEvent.click(input);
		await act(async () =>
			startTransition(() => show(form(city, { ...pace, defaultValue: 'slow' }, { $type: 'late', id: 'late' }))),
		);
		await userEvent.keyboard('Lisb');

		await act(async () => release());

		await waitFor(() => expect(screen.getByText('Arrived')).toBeVisible());
		expect(document.activeElement).toBe(input);
		expect(input).toHaveValue('Lisb');
		expect(onChange).toHaveBeenLastCalledWith({ city: 'Lisb', pace: 'slow' });
	});

	test('that hides the form and shows it again shows what the form holds, not what a control showed', async () => {
		hold();
		open(form(city));
		const input = field('City');
		await userEvent.fill(input, 'Lisb');
		await act(async () => show(form(city, { $type: 'late', id: 'late' })));
		expect(screen.getByText('Waiting')).toBeVisible();
		runtime.container.setValue('city', 'Porto');

		await act(async () => release());

		expect(field('City')).toBe(input);
		expect(input).toHaveValue('Porto');
		expect(runtime.container.getSnapshot().values).toEqual({ city: 'Porto' });
	});

	/** Renders a config in slices and runs `interrupt` between two of them; says whether the config was on screen by then. */
	const between = (config: NormalizedFormConfig, interrupt: () => void) => {
		slowRenders = 0;
		const interrupted = new Promise<boolean>((resolve) => {
			const turn = () => {
				if (slowRenders === 0) return void setTimeout(turn);
				const committed = screen.queryByRole('textbox', { name: 'Pace' }) !== null;
				interrupt();
				resolve(committed);
			};
			setTimeout(turn);
		});
		startTransition(() => show(config));
		return interrupted;
	};
	const rows = Array.from({ length: 12 }, (_, index) => ({ $type: 'slow', id: `slow-${index}` }));

	test('that a key press interrupts keeps the key', async () => {
		const onChange = vi.fn();
		open(form(city), onChange);
		const input = field('City');
		await userEvent.fill(input, 'L');
		await userEvent.click(input);
		await userEvent.keyboard('{End}');

		const committed = await between(form(city, ...rows, pace), () =>
			document.execCommand('insertText', false, 'i'),
		);

		expect(committed).toBe(false);
		await waitFor(() => expect(field('Pace')).toBeVisible());
		expect(field('City')).toBe(input);
		expect(input).toHaveValue('Li');
		await userEvent.keyboard('s');
		expect(input).toHaveValue('Lis');
		expect(onChange).toHaveBeenLastCalledWith({ city: 'Lis' });
	});

	test('that the visitor enters a field during still validates it when they leave', async () => {
		const ruled = { ...city, rules: [{ $type: 'required', message: 'Enter a city' }] };
		open(form(ruled));
		const input = screen.getByRole('textbox', { name: /City/ });

		const committed = await between(form(ruled, ...rows, pace), () => input.focus());

		expect(committed).toBe(false);
		await waitFor(() => expect(field('Pace')).toBeVisible());
		expect(document.activeElement).toBe(input);
		await userEvent.click(field('Pace'));
		await waitFor(() => expect(screen.getByText('Enter a city')).toBeVisible());
	});

	test('that the visitor moves to another field during commits that field when they leave, and the first no more', async () => {
		const town = { ...city, id: 'town', name: 'town', label: 'Town' };
		const list = [city, town];
		open(formOf('onSubmit', ...list));
		await userEvent.click(field('City'));
		await userEvent.click(field('Town'));
		await userEvent.click(field('City'));
		await userEvent.keyboard('Lisbon');
		const before = runtime;

		const committed = await between(formOf('onSubmit', ...list, ...rows, pace), () => field('Town').focus());

		expect(committed).toBe(false);
		await waitFor(() => expect(runtime).not.toBe(before));
		const events: unknown[] = [];
		runtime.container.subscribeFieldEvents((event) => events.push([event.type, event.path]));
		await userEvent.keyboard('P');
		await userEvent.click(field('Pace'));
		await waitFor(() =>
			expect(events).toEqual([
				['commit', 'town'],
				['focus', 'pace'],
			]),
		);
	});
});
