import { vi } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { wizardSpec } from '@/recipes/built-in-specs';
import { defineFormRecipe } from '@/recipes/define-form-recipe';
import type { DerivationRegistrationConstraint } from '@/builder/types.utils';
import type { FormValues } from '@/runtime/types';
import { documentElements, age, yearsLeft } from './document-engine';
import { controlled } from './async-fixtures';
import { insuredSum, projection, yearsToRetirement } from './fixtures';

/** A field whose default is the years left until 65, the age given. */
export const prefilled = (extra: Record<string, unknown> = {}) => ({
	$type: 'number',
	name: 'years',
	label: 'Years',
	defaultValue: { $from: 'years-left' },
	...extra,
});

let formNumber = 0;

export interface BoundStartOptions {
	readonly elements?: unknown[];
	readonly steps?: unknown[];
	readonly derivations?: unknown[];
	readonly registrations?: readonly DerivationRegistrationConstraint[];
	readonly defaults?: Record<string, unknown>;
	readonly owned?: readonly string[];
	readonly mounted?: boolean;
	readonly extra?: Record<string, unknown>;
	/** Shows one step at a time: without it every step is on one page. */
	readonly wizard?: boolean;
}

/** A runtime over `age`, a field bound to the years left, and `years-left` over the age. */
export function startBound(options: BoundStartOptions = {}) {
	formNumber += 1;
	const engine = createFormEngine({
		elements: documentElements,
		derivations: options.registrations ?? [yearsToRetirement, insuredSum, projection],
		recipes: options.wizard ? [defineFormRecipe(wizardSpec, { slots: {} })] : [],
	});
	const config = engine.validateForm({
		id: `bound-default-${formNumber}`,
		derivations: options.derivations ?? [yearsLeft],
		steps: options.steps ?? [{ id: 'one', title: 'One', elements: options.elements ?? [age, prefilled()] }],
		...(options.wizard && { view: { $type: wizardSpec.$type } }),
		...options.extra,
	});
	const onSubmit = vi.fn((_values: FormValues) => undefined);
	const runtime = createFormRuntime({
		engine,
		config,
		defaults: options.defaults,
		owned: options.owned,
		host: { focus: vi.fn(), sync: vi.fn() },
		onSubmit,
	});
	const stop = options.mounted === false ? () => undefined : runtime.mount();
	const value = (path: string) => runtime.container.getValue(path);
	const set = (path: string, next: unknown) => runtime.container.setValue(path, next);
	const dirty = (path: string) => runtime.container.getSnapshot().dirty[path] ?? false;
	return { engine, config, runtime, stop, onSubmit, value, set, dirty };
}

/** {@link startBound} over a derivation of the years left that answers only when the test says. */
export function startAsyncBound(
	options: BoundStartOptions = {},
	entry: Record<string, unknown> = {},
	more: unknown[] = [],
) {
	const slow = controlled(`slow-years-${(formNumber += 1)}`);
	const started = startBound({
		registrations: [slow.registration, insuredSum],
		derivations: [{ ...slow.entry, ...entry }, ...more],
		...options,
	});
	return { ...started, calls: slow.calls };
}
