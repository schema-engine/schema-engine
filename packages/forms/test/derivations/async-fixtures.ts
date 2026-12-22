import { vi, type MockInstance } from 'vitest';
import { createRegistry } from '@schema-engine/registry';
import { createDerivedStore, type DerivedStoreSource } from '@/derivations/derived-store';
import type { AnyDerivationRegistration } from '@/derivations/types';
import type { DerivationRegistrationConstraint } from '@/builder/types.utils';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineDerivation } from '@/derivations/define-derivation';
import { logger } from '@/lib/logger';
import { globalFetch, type FormFetch } from '@/lib/form-fetch';
import { createFormRuntime } from '@/runtime';
import { documentElements } from './document-engine';
import { insuredSum, pensionProjection, yearsToRetirement } from './fixtures';

export const API = 'https://api.example.com';

/** One request the fake server was asked, answered by the test when it chooses to. */
export interface Request {
	readonly url: string;
	readonly body: { age: number; salary: number };
	readonly init: RequestInit;
	respond(response: Response): void;
	fail(error: unknown): void;
}

/** A request function that answers nothing until the test does, and never reaches a network. */
export function fakeServer() {
	const requests: Request[] = [];
	const fetch: FormFetch = (input, init) =>
		new Promise<Response>((resolve, reject) => {
			requests.push({
				url: String(input),
				body: (typeof init?.body === 'string' ? JSON.parse(init.body) : {}) as Request['body'],
				init: init ?? {},
				respond: resolve,
				fail: reject,
			});
		});
	return { requests, fetch };
}

export const answer = (monthlyPension: number, status = 200): Response =>
	new Response(JSON.stringify({ monthlyPension }), { status });

/** A request function whose requests never end, for a test that must not reach a network and does not answer. */
const hang: FormFetch = () => new Promise<Response>(() => undefined);

/** Gives the forms built next an id of their own, since a warning is logged once per form id. */
let formNumber = 0;

export const projectionEntry = {
	$type: 'pension-projection',
	id: 'projection',
	url: `${API}/projection`,
	inputs: { age: 'age', salary: 'salary' },
};

const age = { $type: 'number', name: 'age' };
const salary = { $type: 'number', name: 'salary' };

/** What one call of a controlled derivation was given, and how to settle it. */
export interface Call {
	readonly age: number;
	readonly signal: AbortSignal;
	resolve(value: number): void;
	reject(error: unknown): void;
}

/**
 * An asynchronous derivation of `age` that settles only when the test says, and that ignores its `signal`, like a `derive`
 * that awaits something other than `fetch`.
 */
export function controlled(type = 'controlled-years') {
	const calls: Call[] = [];
	const registration = defineDerivation({
		...yearsToRetirement,
		$type: type,
		async: true,
		derive: ({ inputs, signal }) =>
			new Promise<number>((resolve, reject) => {
				calls.push({ age: inputs.age, signal, resolve, reject });
			}),
	});
	return { calls, registration, entry: { $type: type, id: 'years-left', retirementAge: 65, inputs: { age: 'age' } } };
}

export interface StartOptions {
	readonly elements?: unknown[];
	readonly defaults?: Record<string, unknown>;
	readonly registrations?: readonly DerivationRegistrationConstraint[];
	readonly fetch?: FormFetch;
	readonly origins?: readonly string[];
	readonly mounted?: boolean;
}

/** A mounted runtime of a form that lists `derivations`, on an engine with `registrations` and the given request function. */
export function start(derivations: unknown[], options: StartOptions = {}) {
	formNumber += 1;
	const engine = createFormEngine({
		elements: documentElements,
		derivations: options.registrations ?? [pensionProjection, insuredSum, yearsToRetirement],
		fetch: options.fetch ?? hang,
		derivationOrigins: options.origins ?? [API],
	});
	const config = engine.validateForm({
		id: `async-${formNumber}`,
		derivations,
		steps: [{ id: 'one', title: 'One', elements: options.elements ?? [age, salary] }],
	});
	const runtime = createFormRuntime({
		engine,
		config,
		defaults: options.defaults,
		host: { focus: vi.fn(), sync: vi.fn() },
	});
	const stop = options.mounted === false ? () => undefined : runtime.mount();
	return { engine, runtime, stop };
}

/** Lets every settled promise run its continuations, without advancing the clock. */
export const flush = async (): Promise<void> => {
	await vi.advanceTimersByTimeAsync(0);
};

/** Spies on the package's warnings, and gives the ones the runtime logs for a derivation, which start with its id. */
export function spyOnWarnings(): { warn: MockInstance<typeof logger.warn>; failures: () => unknown[][] } {
	const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
	return { warn, failures: () => warn.mock.calls.filter(([message]) => message.startsWith('Derivation')) };
}

/**
 * A store over a source the test changes with `set`, for what the runtime does not show: reads with no announcement of a
 * change. `more` registers the derivations the entries read besides the first registration.
 */
export function storeOf(
	registration: unknown,
	entries: Array<{ $type: string; id: string; inputs: Record<string, unknown>; debounce?: number }>,
	more: unknown[] = [],
	values: Record<string, unknown> = { age: 40 },
) {
	let current: DerivedStoreSource = { generation: 0, values, participation: { fields: {}, skippedSteps: [] } };
	const onChange = vi.fn();
	const store = createDerivedStore({
		derivations: entries as never,
		registry: createRegistry('Derivation', [registration, ...more] as AnyDerivationRegistration[]),
		fetch: globalFetch,
		origins: [],
		onChange,
		read: () => current,
		readServer: () => current,
		unverified: new Set(),
	});
	return {
		store,
		onChange,
		set: (next: Record<string, unknown>) => {
			current = { ...current, values: next };
		},
	};
}
