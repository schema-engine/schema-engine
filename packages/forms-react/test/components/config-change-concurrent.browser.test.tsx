import { StrictMode, Suspense, ViewTransition, startTransition, use, useEffect, useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { cdp, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import {
	BaseStaticSchema,
	createFormEngine,
	defineDerivation,
	defineStatic,
	type FormRuntime,
	type NormalizedFormConfig,
} from '@schema-engine/forms';
import { ArrayElementRegistration } from '@/components/schema-engine/forms/inputs/form-array-elements.registration';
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

/** Needs a stylesheet, which React loads before it commits the transition that renders this. */
const styled = defineStatic({
	$type: 'styled',
	metadata: { name: 'Styled', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('styled'), href: z.string() }),
	render: function Styled({ href }) {
		return (
			<>
				<link rel="stylesheet" href={href} precedence="default" />
				<p>Styled</p>
			</>
		);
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

const engine = createFormEngine({
	elements: [ArrayElementRegistration, InputElementRegistration, late, slow, styled],
	derivations: [
		defineDerivation({
			$type: 'greeting',
			metadata: { name: 'Greeting' },
			schema: z.strictObject({}),
			input: z.strictObject({ name: z.string() }),
			output: z.string(),
			derive: ({ inputs }) => `Hello ${inputs.name}`,
		}),
	],
});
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

	test('that a key press interrupts keeps a derived default, which goes on following', async () => {
		const greeted = (...more: Array<Record<string, unknown>>) =>
			engine.validateForm({
				id: 'trip',
				derivations: [{ $type: 'greeting', id: 'hello', inputs: { name: 'city' } }],
				steps: [
					{
						id: 'main',
						title: 'Trip',
						elements: [
							{ ...city, defaultValue: 'Porto' },
							{ ...city, id: 'note', name: 'note', label: 'Note' },
							{ ...city, id: 'hello', name: 'hello', label: 'Hello', defaultValue: { $from: 'hello' } },
							...more,
						],
					},
				],
			} as Parameters<typeof engine.validateForm>[0]);
		open(greeted());
		await waitFor(() => expect(field('Hello')).toHaveValue('Hello Porto'));
		await userEvent.click(field('Note'));
		await userEvent.keyboard('a');

		const committed = await between(greeted(...rows, pace), () => document.execCommand('insertText', false, 'b'));

		expect(committed).toBe(false);
		await waitFor(() => expect(field('Pace')).toBeVisible());
		expect(field('Note')).toHaveValue('ab');
		expect(field('Hello')).toHaveValue('Hello Porto');
		expect(runtime.container.getSnapshot().owned).toBeUndefined();
		await userEvent.fill(field('City'), 'Faro');
		await waitFor(() => expect(field('Hello')).toHaveValue('Hello Faro'));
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

describe.each([{ strict: true }, { strict: false }])(
	'a config whose commit React holds back (StrictMode $strict)',
	({ strict }) => {
		let paused: string | undefined;
		let sheet = 0;
		const onPaused = ({ requestId }: { requestId: string }) => {
			paused = requestId;
		};

		beforeEach(async () => {
			paused = undefined;
			cdp().on('Fetch.requestPaused', onPaused);
			await cdp().send('Fetch.enable', { patterns: [{ urlPattern: '*held-sheet*' }] });
		});
		afterEach(async () => {
			cdp().off('Fetch.requestPaused', onPaused);
			await cdp().send('Fetch.disable');
		});

		const open = (first: NormalizedFormConfig, onChange?: (values: unknown) => void) => {
			const page = <Page first={first} onChange={onChange} />;
			render(strict ? <StrictMode>{page}</StrictMode> : page);
		};

		/** Renders a config that needs a stylesheet, runs `meanwhile` while React waits for it, then lets it load. */
		const hold = async (elements: Array<Record<string, unknown>>, meanwhile: () => Promise<unknown>) => {
			const before = runtime;
			sheet += 1;
			const href = `/held-sheet-${strict}-${sheet}.css`;
			startTransition(() => show(formOf('onSubmit', ...elements, { $type: 'styled', id: 'styled', href })));
			await waitFor(() => expect(paused).toBeDefined());
			await meanwhile();
			expect(screen.queryByText('Styled')).toBeNull();
			await cdp().send('Fetch.fulfillRequest', {
				requestId: paused!,
				responseCode: 200,
				responseHeaders: [{ name: 'content-type', value: 'text/css' }],
				body: '',
			});
			await waitFor(() => expect(runtime).not.toBe(before));
		};
		const slowPace = { ...pace, defaultValue: 'slow' };

		test('keeps what the visitor types meanwhile, with the focus and the caret', async () => {
			const onChange = vi.fn();
			open(form(city), onChange);
			const input = field('City');
			await userEvent.click(input);
			await userEvent.keyboard('Lis');

			await hold([slowPace, city], () => userEvent.keyboard('n{ArrowLeft}bo'));

			expect(field('City')).toBe(input);
			expect(document.activeElement).toBe(input);
			expect(input).toHaveValue('Lisbon');
			expect(input.selectionStart).toBe(5);
			expect(runtime.container.getSnapshot().values).toEqual({ city: 'Lisbon', pace: 'slow' });
			expect(onChange).toHaveBeenLastCalledWith({ city: 'Lisbon', pace: 'slow' });
			expect(onChange.mock.calls.filter(([values]) => 'pace' in (values as object))).toHaveLength(1);
			await userEvent.keyboard('{End}!');
			expect(onChange).toHaveBeenLastCalledWith({ city: 'Lisbon!', pace: 'slow' });
		});

		test('keeps a composition that goes on through the commit', async () => {
			open(form(city));
			const input = field('City');
			await userEvent.click(input);
			await userEvent.keyboard('N');
			const ended = vi.fn();
			input.addEventListener('compositionend', ended);

			await hold([city, pace], () =>
				cdp().send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 }),
			);

			expect(ended).not.toHaveBeenCalled();
			expect(input).toHaveValue('Nに');
			await cdp().send('Input.insertText', { text: '日本' });
			expect(input).toHaveValue('N日本');
			expect(runtime.container.getSnapshot().values).toMatchObject({ city: 'N日本' });
		});

		test('goes on in the field the visitor moves to meanwhile', async () => {
			const town = { ...city, id: 'town', name: 'town', label: 'Town' };
			open(formOf('onSubmit', city, town));
			await userEvent.click(field('City'));
			await userEvent.click(field('Town'));
			await userEvent.click(field('City'));
			await userEvent.keyboard('Lisbon');

			await hold([city, town, pace], () => userEvent.click(field('Town')));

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

		test.each([{ adds: false }, { adds: true }])(
			'keeps what the visitor types meanwhile in a row (and adds a row: $adds)',
			async ({ adds }) => {
				const stops = {
					$type: 'arrayElements',
					id: 'stops',
					name: 'stops',
					label: 'Stops',
					elements: [city, { ...city, id: 'note', name: 'note', label: 'Note' }],
					defaultValue: [{ city: 'Porto' }, { city: 'Faro' }],
				};
				open(form(stops));
				const second = screen.getAllByRole<HTMLInputElement>('textbox', { name: 'City' })[1]!;
				await userEvent.click(second);
				await userEvent.keyboard('{End}?');

				await hold([pace, stops], async () => {
					if (adds) await userEvent.click(screen.getByRole('button', { name: 'Add item' }));
					await userEvent.click(second);
					await userEvent.keyboard('{End}!');
				});

				expect(document.activeElement).toBe(second);
				expect(second).toHaveValue('Faro?!');
				const { stops: rows } = runtime.container.getSnapshot().values as { stops: Array<{ city?: string }> };
				expect(rows).toHaveLength(adds ? 3 : 2);
				expect(rows.map((row) => row.city).slice(0, 2)).toEqual(['Porto', 'Faro?!']);
				expect(screen.getAllByRole('textbox', { name: 'City' })).toHaveLength(rows.length);
			},
		);

		test('drops what the visitor types meanwhile in a field that is gone, and keeps the rest', async () => {
			const onChange = vi.fn();
			open(formOf('onSubmit', city, pace), onChange);
			await userEvent.click(field('Pace'));
			await userEvent.keyboard('very ');
			await userEvent.click(field('City'));
			await userEvent.keyboard('Lis');

			await hold([city], async () => {
				await userEvent.keyboard('bon');
				await userEvent.click(field('Pace'));
				await userEvent.keyboard('fast');
			});

			expect(screen.queryByRole('textbox', { name: 'Pace' })).toBeNull();
			expect(field('City')).toHaveValue('Lisbon');
			expect(runtime.container.getFocusedPath()).toBeUndefined();
			expect(onChange).toHaveBeenLastCalledWith({ city: 'Lisbon' });
		});

		test('keeps what the visitor types while an earlier view transition animates', async () => {
			let flip: () => void = () => undefined;
			function Banner() {
				const [on, setOn] = useState(false);
				useEffect(() => {
					flip = () => setOn(true);
				}, []);
				return on ? (
					<ViewTransition>
						<p>Banner</p>
					</ViewTransition>
				) : null;
			}
			const style = document.createElement('style');
			style.textContent =
				'::view-transition-group(*), ::view-transition-new(*), ::view-transition-old(*) { animation-duration: 1.5s; }';
			document.head.append(style);
			render(
				<>
					<Banner />
					<Page first={form(city)} />
				</>,
			);
			const input = field('City');
			await userEvent.click(input);
			await userEvent.keyboard('Li');
			const before = runtime;
			startTransition(() => flip());
			await waitFor(() => expect(document.getAnimations().length).toBeGreaterThan(0));

			startTransition(() => show(form(city, pace)));
			await new Promise((resolve) => setTimeout(resolve, 100));
			await userEvent.keyboard('sb');
			expect(runtime).toBe(before);

			await waitFor(() => expect(runtime).not.toBe(before), { timeout: 5000 });
			style.remove();
			expect(field('City')).toBe(input);
			expect(input).toHaveValue('Lisb');
			expect(runtime.container.getSnapshot().values).toMatchObject({ city: 'Lisb' });
		});
	},
);
