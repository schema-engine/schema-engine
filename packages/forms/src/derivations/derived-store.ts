import type { Debounce } from '@schema-engine/actions';
import { foldFieldParticipation, type Participation } from '../engine/value-validation.js';
import type { FormFetch } from '../lib/form-fetch.js';
import { resolveFieldRef } from '../lib/field-ref.js';
import { logger, loggableError } from '../lib/logger.js';
import { getValueAtPath } from '../lib/path-values.js';
import type { DerivationRegistry } from '../registries/index.js';
import { ABSENT, answerDerivation, derivationIssue, prepareInputs } from './evaluate.js';
import { createDerivationCache, inputsKey } from './derivation-cache.js';
import { derivationFetch } from './origin-fetch.js';
import { sameContent } from './same-content.js';
import { isDerivedReference, ownKeysOf, readReferencePath, type FormDerivationInput } from './reference.js';
import type { AnyDerivationRegistration, DerivationIssue, DerivedResult } from './types.js';

/** What the store reads of a form each time it is asked: the values and what takes part. */
export interface DerivedStoreSource {
	readonly generation: number;
	readonly values: unknown;
	readonly participation: Pick<Participation, 'fields'>;
}

/** What {@link createDerivedStore} needs. */
export interface DerivedStoreOptions {
	/** The `derivations` of the normalized form. */
	readonly derivations: readonly FormDerivationInput[] | undefined;
	readonly registry: Pick<DerivationRegistry, 'get'>;
	readonly fetch: FormFetch;
	/** What each derivation's `schema` parsed its entry's own keys into, by id, where the form was normalized; an entry not in it gives its own keys. */
	readonly configs?: ReadonlyMap<string, unknown>;
	/** The origins, beside the page's own, that the `fetch` a derivation receives may reach. */
	readonly origins: readonly string[];
	readonly read: () => DerivedStoreSource;
	/** Called when a derivation that runs over time settles with an answer that is still wanted, so a subscriber can read it. */
	readonly onChange: () => void;
	/** The ids whose inputs `validateForm` could not compare with the fields they read, which the store warns about when one is invalid. */
	readonly unverified: ReadonlySet<string>;
}

/**
 * The derived results of one form, read by id.
 *
 * @remarks It forgets what it held when the generation of the form it reads has changed, which is a reset of the form
 * whether or not a runtime is mounted to see it.
 */
export interface DerivedStore {
	/** The result of the derivation `id`, or `undefined` when the form lists none. */
	get(id: string): DerivedResult | undefined;
	/** Forgets what was held and aborts what runs when the form was reset since the store last looked, so a reset needs no reader to take effect. */
	sync(): void;
	/**
	 * Lets derivations that run over time run, and gives the function that stops them.
	 *
	 * @remarks
	 * Until it is called, such a derivation is `idle`, so server markup and the first client render agree and nothing
	 * is requested before the form is on the page. The function it returns aborts every run, and a derivation that was running
	 * is read as new inputs next time, while an answer it already holds is kept.
	 */
	mount(): () => void;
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

/** The inputs a derivation was asked to answer, with what is needed to run it. */
interface Wanted {
	readonly entry: FormDerivationInput;
	readonly registration: AnyDerivationRegistration;
	/** The inputs as read, by name. */
	readonly inputs: Record<string, unknown>;
	/** The inputs as the `input` schema parsed them, which `derive` receives. */
	readonly parsed: unknown;
	/** The key its answer is kept under, or `undefined` when the inputs cannot be written down. */
	readonly key: string | undefined;
}

/** A call of `derive` in flight: aborted when its answer is no longer wanted, and from the epoch it began in. */
interface Run {
	readonly controller: AbortController;
	readonly epoch: number;
	readonly inputs: Record<string, unknown>;
	readonly key: string | undefined;
}

/** What one derivation that runs over time has: the call in flight, and the newest inputs waiting for it to end. */
interface Lane {
	running?: Run;
	wanted?: Wanted;
	/** The wait of a derivation with `debounce` for quiet, and when the first change of the burst it ends was made. */
	timer?: ReturnType<typeof setTimeout>;
	burstStart?: number;
}

interface Pass {
	readonly values: unknown;
	readonly fields: DerivedStoreSource['participation']['fields'];
	readonly results: Map<string, DerivedResult | undefined>;
	readonly visiting: Set<string>;
}

/** What the log says of an issue: the kind of failure and where, never a value. */
const describe = (issue: DerivationIssue): string => {
	const { path, reason, input, upstream, status, origin } = issue.params ?? {};
	const at = typeof path === 'string' && path !== '' ? ` at '${path}'` : '';
	switch (issue.type) {
		case 'inputMismatch':
			return `found an input the input schema refuses${at}. The form could not compare the kind of its inputs with the fields they read ahead of time.`;
		case 'pathMissing':
			return `reads '${String(path)}' of the result of '${String(upstream)}' for input '${String(input)}', and that answer has no such member.`;
		case 'originRefused':
			return reason === 'redirect'
				? 'was redirected somewhere that cannot be checked against derivationOrigins.'
				: `asked for ${typeof origin === 'string' ? `'${origin}'` : 'a URL it cannot resolve'}, which is neither the page's origin nor one of derivationOrigins.`;
		case 'derivationFailed':
			if (reason === 'unregistered') return 'names a $type no derivation is registered for.';
			if (reason === 'selfReference') return 'reads its own result.';
			if (reason === 'status') return `got a response that is not 2xx (status ${String(status)}).`;
			if (reason === 'network') return 'failed before its request got a response.';
			return 'failed with derivationFailed: derive threw or rejected.';
		default:
			return `failed with ${issue.type}${at}.`;
	}
};

const sameAs = (previous: DerivedResult, next: DerivedResult): boolean => sameContent(previous, next);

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
	let seen: number | undefined;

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
			if (
				issue.type === 'upstreamFailed' ||
				(issue.params?.upstream !== undefined && issue.type === 'inputMismatch')
			)
				continue;
			if (issue.type === 'inputMismatch' && !options.unverified.has(entry.id)) continue;
			logOnce(
				entry,
				issue.type,
				describe(issue),
				...(issue.type === 'derivationFailed' || issue.type === 'originRefused'
					? thrown.map(loggableError)
					: []),
			);
		}
	};

	const withLastValue = (id: string, result: DerivedResult): DerivedResult =>
		result.status === 'error' || result.status === 'pending' ? { ...result, value: lastValues.get(id) } : result;

	const lanes = new Map<string, Lane>();
	const kinds = new Map<string, 'sync' | 'async'>();
	const cache = createDerivationCache();
	let mounted = false;
	let epoch = 0;

	const laneOf = (id: string): Lane => {
		let lane = lanes.get(id);
		if (!lane) {
			lane = {};
			lanes.set(id, lane);
		}
		return lane;
	};

	/** Aborts the run in flight and forgets the inputs that waited, as nothing wants an answer any more. */
	const release = (id: string): void => {
		const lane = lanes.get(id);
		if (!lane) return;
		lane.wanted = undefined;
		clearTimeout(lane.timer);
		lane.timer = undefined;
		lane.burstStart = undefined;
		lane.running?.controller.abort();
	};

	const releaseAll = (): void => {
		for (const id of lanes.keys()) release(id);
	};

	/** Drops what is held for a derivation that runs over time, except an answer, which stays good for the inputs it was given. */
	const forgetUnfinished = (): void => {
		for (const [id, kind] of kinds) {
			if (kind === 'async' && held.get(id)?.result.status !== 'ready') held.delete(id);
		}
		pass = undefined;
	};

	const reset = (): void => {
		epoch += 1;
		held = new Map();
		lastValues = new Map();
		pass = undefined;
		cache.clear();
		releaseAll();
	};

	const callDerive = (
		entry: FormDerivationInput,
		registration: AnyDerivationRegistration,
		wanted: { readonly inputs: Record<string, unknown>; readonly parsed: unknown },
		controller: AbortController,
		thrown: unknown[],
		requests: AbortSignal = controller.signal,
	): DerivedResult | Promise<DerivedResult> =>
		answerDerivation(registration, { id: entry.id, $type: entry.$type }, wanted.parsed, {
			config: options.configs?.has(entry.id) ? options.configs.get(entry.id) : ownKeysOf(entry),
			inputs: wanted.inputs,
			signal: controller.signal,
			fetch: derivationFetch(options.fetch, { origins: options.origins, signal: requests }),
			onThrow: (error) => thrown.push(error),
		});

	/** Holds `run` as the one in flight of its lane, and applies its answer when it settles if it is still wanted. */
	const track = (
		entry: FormDerivationInput,
		lane: Lane,
		run: Run,
		outcome: Promise<DerivedResult>,
		thrown: readonly unknown[],
	): void => {
		lane.running = run;
		void outcome.then((answer) => {
			if (lane.running === run) lane.running = undefined;
			if (!run.controller.signal.aborted && run.epoch === epoch) {
				const settled = withLastValue(entry.id, answer);
				held.set(entry.id, { inputs: run.inputs, result: settled });
				if (settled.status === 'ready') {
					lastValues.set(entry.id, settled.value);
					if (run.key !== undefined) cache.write(entry.id, run.key, settled.value);
				}
				logFailure(entry, settled, thrown);
				pass = undefined;
				options.onChange();
			}
			pump(lane);
		});
	};

	/** Starts the newest wanted inputs of a lane once nothing runs in it, which keeps the runs of one derivation from overlapping. */
	function pump(lane: Lane): void {
		const { wanted } = lane;
		if (lane.running || lane.timer !== undefined || !wanted || !mounted) return;
		lane.wanted = undefined;
		const controller = new AbortController();
		const thrown: unknown[] = [];
		const outcome = callDerive(wanted.entry, wanted.registration, wanted, controller, thrown);
		track(
			wanted.entry,
			lane,
			{ controller, epoch, inputs: wanted.inputs, key: wanted.key },
			Promise.resolve(outcome),
			thrown,
		);
	}

	/** Starts the wait for quiet, which each change of the inputs restarts and `maxWait` caps from the first change. */
	const wait = (lane: Lane, debounce: Debounce): void => {
		const { wait: quiet, maxWait } = typeof debounce === 'number' ? { wait: debounce } : debounce;
		const now = Date.now();
		lane.burstStart ??= now;
		const delay = maxWait === undefined ? quiet : Math.max(0, Math.min(quiet, lane.burstStart + maxWait - now));
		clearTimeout(lane.timer);
		lane.timer = setTimeout(() => {
			lane.timer = undefined;
			lane.burstStart = undefined;
			pump(lane);
		}, delay);
	};

	/** Asks for an answer for `wanted`, which is `pending` until it arrives, and idle where nothing may run yet. */
	const schedule = (lane: Lane, wanted: Wanted): Held => {
		lane.running?.controller.abort();
		if (!mounted) {
			lane.wanted = undefined;
			return { inputs: wanted.inputs, result: ABSENT };
		}
		lane.wanted = wanted;
		if (wanted.entry.debounce === undefined) pump(lane);
		else wait(lane, wanted.entry.debounce);
		return {
			inputs: wanted.inputs,
			result: withLastValue(wanted.entry.id, { status: 'pending', value: undefined }),
		};
	};

	const plan = (entry: FormDerivationInput, current: Pass): Computation => {
		const registration = options.registry.get(entry.$type);
		const derivation = { id: entry.id, $type: entry.$type };
		if (!registration) {
			const result: DerivedResult = {
				status: 'error',
				value: undefined,
				issues: [derivationIssue('derivationFailed', derivation, { reason: 'unregistered' })],
			};
			logFailure(entry, result, []);
			return blocked(result);
		}
		const inputs: Record<string, unknown> = {};
		const upstream: DerivedResult[] = [];
		const upstreamIds: string[] = [];
		const upstreamNames: string[] = [];
		const pathIssues: DerivationIssue[] = [];
		for (const [name, source] of Object.entries(entry.inputs)) {
			if (!isDerivedReference(source)) {
				const path = resolveFieldRef(source);
				const state = foldFieldParticipation(current.fields, path);
				inputs[name] =
					path === '' || state.hidden || state.disabled ? undefined : getValueAtPath(current.values, path);
				continue;
			}
			const result = resolve(source.$from, current) ?? ABSENT;
			upstream.push(result);
			upstreamIds.push(source.$from);
			upstreamNames.push(name);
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
			const result = withLastValue(entry.id, { status: 'error', value: undefined, issues: pathIssues });
			logFailure(entry, result, []);
			return blocked(result);
		}
		if (stop === 'idle') {
			const refused = upstream.flatMap((result, index) =>
				result.status === 'idle' && result.reason === 'invalid'
					? [
							derivationIssue('inputMismatch', derivation, {
								input: upstreamNames[index],
								upstream: upstreamIds[index],
							}),
						]
					: [],
			);
			return blocked(refused.length > 0 ? { status: 'idle', reason: 'invalid', issues: refused } : ABSENT);
		}

		const before = held.get(entry.id);
		if (before?.inputs && sameContent(before.inputs, inputs)) return before;
		const prepared = prepareInputs(registration, derivation, inputs);
		if (!prepared.ready) {
			release(entry.id);
			logFailure(entry, prepared.result, []);
			return { inputs, result: prepared.result };
		}
		const lane = laneOf(entry.id);
		const key = kinds.get(entry.id) === 'sync' ? undefined : inputsKey(inputs);
		const kept = key === undefined ? undefined : cache.read(entry.id, key);
		if (kept) {
			release(entry.id);
			lastValues.set(entry.id, kept.value);
			return { inputs, result: { status: 'ready', value: kept.value } };
		}
		const wanted: Wanted = { entry, registration, inputs, parsed: prepared.inputs, key };
		if (kinds.get(entry.id) === 'async') return schedule(lane, wanted);

		const probing = kinds.get(entry.id) === undefined && (!mounted || entry.debounce !== undefined);
		const controller = new AbortController();
		const thrown: unknown[] = [];
		const outcome = callDerive(
			entry,
			registration,
			wanted,
			controller,
			thrown,
			probing ? AbortSignal.abort() : undefined,
		);
		if (!(outcome instanceof Promise)) {
			kinds.set(entry.id, 'sync');
			release(entry.id);
			const result = withLastValue(entry.id, outcome);
			if (result.status === 'ready') lastValues.set(entry.id, result.value);
			logFailure(entry, result, thrown);
			return { inputs, result };
		}
		kinds.set(entry.id, 'async');
		if (probing) {
			controller.abort();
			return schedule(lane, wanted);
		}
		lane.running?.controller.abort();
		track(entry, lane, { controller, epoch, inputs, key }, outcome, thrown);
		return { inputs, result: withLastValue(entry.id, { status: 'pending', value: undefined }) };
	};

	/** What `plan` decides, and a lane released when nothing can run: something it reads is not ready, or it is not wanted. */
	const compute = (entry: FormDerivationInput, current: Pass): Computation => {
		const computed = plan(entry, current);
		if (computed.inputs === undefined) release(entry.id);
		return computed;
	};

	function resolve(id: string, current: Pass): DerivedResult | undefined {
		if (current.results.has(id)) return current.results.get(id);
		const entry = entries.get(id);
		if (!entry) return undefined;
		if (current.visiting.has(id)) {
			const result: DerivedResult = {
				status: 'error',
				value: undefined,
				issues: [derivationIssue('derivationFailed', { id, $type: entry.$type }, { reason: 'selfReference' })],
			};
			logFailure(entry, result, []);
			return result;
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

	const sync = (): void => {
		const { generation } = options.read();
		if (seen !== undefined && seen !== generation) reset();
		seen = generation;
	};

	return {
		get(id) {
			sync();
			const source = options.read();
			const { fields } = source.participation;
			if (!pass || pass.values !== source.values || pass.fields !== fields) {
				pass = { values: source.values, fields, results: new Map(), visiting: new Set() };
			}
			return resolve(id, pass);
		},
		sync,
		mount() {
			mounted = true;
			forgetUnfinished();
			return () => {
				mounted = false;
				releaseAll();
				forgetUnfinished();
			};
		},
	};
}
