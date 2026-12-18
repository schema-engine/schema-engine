import { reconcile } from '../state-container/value-tree.js';
import { foldFieldParticipation, type Participation } from '../engine/value-validation.js';
import type { FormFetch } from '../lib/form-fetch.js';
import { resolveFieldRef } from '../lib/field-ref.js';
import { logger, loggableError } from '../lib/logger.js';
import { getValueAtPath } from '../lib/path-values.js';
import type { DerivationRegistry } from '../registries/index.js';
import { ABSENT, derivationIssue, evaluateDerivation } from './evaluate.js';
import { isDerivedReference, ownKeysOf, readReferencePath, type FormDerivationInput } from './reference.js';
import type { DerivationIssue, DerivedResult } from './types.js';

/** What the store reads of a form each time it is asked: the values and what takes part. */
export interface DerivedStoreSource {
	readonly values: unknown;
	readonly participation: Pick<Participation, 'fields'>;
}

/** What {@link createDerivedStore} needs. */
export interface DerivedStoreOptions {
	/** The `derivations` of the normalized form. */
	readonly derivations: readonly FormDerivationInput[] | undefined;
	readonly registry: Pick<DerivationRegistry, 'get'>;
	readonly fetch: FormFetch;
	readonly read: () => DerivedStoreSource;
	/** The ids whose inputs `validateForm` could not compare with the fields they read, which the store warns about when one is invalid. */
	readonly unverified: ReadonlySet<string>;
}

/** The derived results of one form, read by id. */
export interface DerivedStore {
	/** The result of the derivation `id`, or `undefined` when the form lists none. */
	get(id: string): DerivedResult | undefined;
	/** Forgets what it held, as the form's own values are forgotten by a reset. */
	reset(): void;
}

/**
 * What the results a derivation reads decide before it runs: `'error'` when one failed, `'pending'` when one is still
 * running, `'idle'` when one has no value yet, and `undefined` when all are ready.
 *
 * @remarks A failure outranks waiting, and waiting outranks having no value, since a dependent of a failed result can never
 * become ready by waiting. A synchronous derivation is never pending, so `'pending'` can only come from a result that
 * runs over time.
 */
export function blockedBy(upstream: readonly DerivedResult[]): 'error' | 'pending' | 'idle' | undefined {
	if (upstream.some(({ status }) => status === 'error')) return 'error';
	if (upstream.some(({ status }) => status === 'pending')) return 'pending';
	if (upstream.some(({ status }) => status === 'idle')) return 'idle';
	return undefined;
}

interface Held {
	readonly inputs: Record<string, unknown> | undefined;
	readonly result: DerivedResult;
}

type Computation = Held;

interface Pass {
	readonly values: unknown;
	readonly fields: DerivedStoreSource['participation']['fields'];
	readonly results: Map<string, DerivedResult | undefined>;
	readonly visiting: Set<string>;
}

const sameAs = (previous: DerivedResult, next: DerivedResult): boolean => reconcile(previous, next) === previous;

/** A result with no inputs it was computed from, because something it reads decided it before it could run. */
const blocked = (result: DerivedResult): Held => ({ inputs: undefined, result });

/**
 * Holds the results of a form's derivations, computed when they are asked for and not before.
 *
 * @remarks
 * Nothing runs until `get` is called, so a derivation nobody reads is never called. One `get` resolves the derivations it
 * reads first, over the values and participation current then, and each is computed once per change of either. The
 * inputs of a derivation are read from fields that take part (a hidden or disabled field, or one in a skipped step, reads
 * as absent) and from the results of others. A derivation is run again only when its resolved inputs differ from the ones
 * it last ran with, which is why `derive` must be pure; the result object that comes back is the same one while its content
 * is. An `error` keeps the last value the derivation was `ready` with.
 *
 * A failure is logged once per derivation and kind with the `$type`, the kind and the paths the schema reported, and
 * never a value. A dependent's `upstreamFailed` is not logged again, since the failed derivation was.
 */
export function createDerivedStore(options: DerivedStoreOptions): DerivedStore {
	const entries = new Map((options.derivations ?? []).map((entry) => [entry.id, entry]));
	let held = new Map<string, Held>();
	let lastValues = new Map<string, unknown>();
	const logged = new Set<string>();
	let pass: Pass | undefined;

	const logOnce = (entry: FormDerivationInput, type: string, text: string, ...details: unknown[]): void => {
		const key = `${entry.id}\n${type}`;
		if (logged.has(key)) return;
		logged.add(key);
		logger.warn(`Derivation '${entry.id}' ($type '${entry.$type}') ${text}`, ...details);
	};

	const logFailure = (entry: FormDerivationInput, result: DerivedResult, thrown: readonly unknown[]): void => {
		const issues =
			result.status === 'error' || (result.status === 'idle' && 'issues' in result) ? result.issues : [];
		for (const issue of issues) {
			if (issue.type === 'upstreamFailed') continue;
			const invalid = issue.type === 'inputMismatch';
			if (invalid && !options.unverified.has(entry.id)) continue;
			const { path } = issue.params ?? {};
			const at = typeof path === 'string' && path !== '' ? ` at '${path}'` : '';
			logOnce(
				entry,
				issue.type,
				invalid
					? `found an input the input schema refuses${at}. The form could not compare the kind of its inputs with the fields they read ahead of time.`
					: `failed with ${issue.type}${at}.`,
				...(issue.type === 'derivationFailed' ? thrown.map(loggableError) : []),
			);
		}
	};

	const withLastValue = (id: string, result: DerivedResult): DerivedResult =>
		result.status === 'error' || result.status === 'pending' ? { ...result, value: lastValues.get(id) } : result;

	const compute = (entry: FormDerivationInput, current: Pass): Computation => {
		const registration = options.registry.get(entry.$type);
		const derivation = { id: entry.id, $type: entry.$type };
		if (!registration) {
			return blocked({
				status: 'error',
				value: undefined,
				issues: [
					derivationIssue(
						'derivationFailed',
						derivation,
						{},
						`No derivation is registered for $type '${entry.$type}'.`,
					),
				],
			});
		}
		const inputs: Record<string, unknown> = {};
		const upstream: DerivedResult[] = [];
		const upstreamIds: string[] = [];
		const pathIssues: DerivationIssue[] = [];
		for (const [name, source] of Object.entries(entry.inputs)) {
			if (!isDerivedReference(source)) {
				const path = resolveFieldRef(source);
				const state = foldFieldParticipation(current.fields, path);
				inputs[name] = state.hidden || state.disabled ? undefined : getValueAtPath(current.values, path);
				continue;
			}
			const result = resolve(source.$from, current) ?? ABSENT;
			upstream.push(result);
			upstreamIds.push(source.$from);
			if (result.status !== 'ready') {
				inputs[name] = undefined;
				continue;
			}
			if (source.path === undefined) {
				inputs[name] = result.value;
				continue;
			}
			const member = readReferencePath(result.value, source.path);
			inputs[name] = member.found ? member.value : undefined;
			if (!member.found) {
				pathIssues.push(
					derivationIssue('pathMissing', derivation, {
						input: name,
						path: source.path,
						upstream: source.$from,
					}),
				);
			}
		}
		const stop = blockedBy(upstream);
		if (stop === 'error') {
			const failed = upstreamIds.filter((_, index) => upstream[index]?.status === 'error');
			return blocked(
				withLastValue(entry.id, {
					status: 'error',
					value: undefined,
					issues: failed.map((id) => derivationIssue('upstreamFailed', derivation, { upstream: id })),
				}),
			);
		}
		if (stop === 'pending') return blocked(withLastValue(entry.id, { status: 'pending', value: undefined }));
		if (pathIssues.length > 0) {
			return blocked(withLastValue(entry.id, { status: 'error', value: undefined, issues: pathIssues }));
		}
		if (stop === 'idle') return blocked(ABSENT);

		const before = held.get(entry.id);
		if (before?.inputs && reconcile(before.inputs, inputs) === before.inputs) return before;
		const thrown: unknown[] = [];
		const result = withLastValue(
			entry.id,
			evaluateDerivation(registration, derivation, {
				config: ownKeysOf(entry),
				inputs,
				signal: neverAborted,
				fetch: options.fetch,
				onThrow: (error) => thrown.push(error),
			}),
		);
		if (result.status === 'ready') lastValues.set(entry.id, result.value);
		logFailure(entry, result, thrown);
		return { inputs, result };
	};

	function resolve(id: string, current: Pass): DerivedResult | undefined {
		if (current.results.has(id)) return current.results.get(id);
		const entry = entries.get(id);
		if (!entry) return undefined;
		if (current.visiting.has(id)) {
			return {
				status: 'error',
				value: undefined,
				issues: [
					derivationIssue(
						'derivationFailed',
						{ id, $type: entry.$type },
						{},
						'The derivation reads its own result.',
					),
				],
			};
		}
		current.visiting.add(id);
		const { inputs, result: computed } = compute(entry, current);
		current.visiting.delete(id);
		const previous = held.get(id)?.result;
		const result = previous !== undefined && sameAs(previous, computed) ? previous : computed;
		held.set(id, { inputs, result });
		current.results.set(id, result);
		return result;
	}

	return {
		get(id) {
			const source = options.read();
			const { fields } = source.participation;
			if (!pass || pass.values !== source.values || pass.fields !== fields) {
				pass = { values: source.values, fields, results: new Map(), visiting: new Set() };
			}
			return resolve(id, pass);
		},
		reset() {
			held = new Map();
			lastValues = new Map();
			pass = undefined;
		},
	};
}

const neverAborted: AbortSignal = new AbortController().signal;
