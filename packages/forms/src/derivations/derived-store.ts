import { debounceDelay, type Debounce } from '@schema-engine/actions';
import { foldFieldParticipation, type Participation } from '../engine/value-validation.js';
import { boundValueSchema } from '../lib/normalized-form-config.js';
import type { DerivationRegistry, ElementRegistry } from '../registries/index.js';
import { boundIds, boundIdsOf, boundReaderPaths } from './bound-readers.js';
import { boundFields, boundValueProps } from './bound-values.js';
import { createBoundDefaults, type BoundDefaults, type BoundDefaultsStart } from './bound-defaults.js';
import type { ContainerInternals } from '../state-container/create-form-state-container.js';
import type { BoundValueSchemas } from '../state-container/types.js';
import type { FormFetch } from '../lib/form-fetch.js';
import { resolveFieldRef } from '../lib/field-ref.js';
import { logger, loggableError } from '../lib/logger.js';
import { ValidationSuperseded } from '../schemas/validation/errors.js';
import { isMarked } from '../state-container/selectors.js';
import { getValueAtPath } from '../lib/path-values.js';
import { ABSENT, answerDerivation, derivationIssue, isAbsent, prepareInputs } from './evaluate.js';
import { createDerivationCache } from './derivation-cache.js';
import { exactKey } from '../lib/exact-key.js';
import { derivationFetch } from './origin-fetch.js';
import { sameContent } from '../lib/same-content.js';
import { isDerivedReference, ownKeysOf, readReferencePath, type FormDerivationInput } from './reference.js';
import type { AnyDerivationRegistration, DerivationIssue, DerivationRun, DerivedResult } from './types.js';

/** What the store reads of a form each time it is asked: the values and what takes part. */
export interface DerivedStoreSource {
	readonly generation: number;
	readonly values: unknown;
	readonly participation: Pick<Participation, 'fields' | 'skippedSteps'>;
	/** The paths the user has been in and the paths with an error, which decide whether a field whose bound props changed is checked again. */
	readonly touched?: Readonly<Record<string, unknown>>;
	readonly errors?: Readonly<Record<string, unknown>>;
}

/** What {@link createDerivedStore} needs. */
export interface DerivedStoreOptions {
	/** The `derivations` of the normalized form. */
	readonly derivations: readonly FormDerivationInput[] | undefined;
	readonly registry: Pick<DerivationRegistry, 'get'>;
	/**
	 * The steps and the elements' registrations, which say which elements bind a prop to a derivation.
	 *
	 * @remarks An element that is hidden no longer reads what it binds, so a derivation that only such elements read stops running: see {@link DerivedStore.invalidate}.
	 */
	readonly elements?: {
		readonly steps: readonly { readonly elements: readonly object[] }[];
		readonly registry: Pick<ElementRegistry, 'get'>;
	};
	readonly fetch: FormFetch;
	/** What each derivation's `schema` parsed its entry's own keys into, by id, where the form was normalized; an entry not in it gives its own keys. */
	readonly configs?: ReadonlyMap<string, unknown>;
	/** The origins, beside the page's own, that the `fetch` a derivation receives may reach. */
	readonly origins: readonly string[];
	readonly read: () => DerivedStoreSource;
	/** What the form held before it was mounted, the container's server snapshot, which {@link DerivedStore.getServer} reads. */
	readonly readServer: () => DerivedStoreSource;
	/** Called when a derivation that runs over time settles with an answer that is still wanted, so a subscriber can read it. */
	readonly onChange: () => void;
	/** The ids whose inputs `validateForm` could not compare with the fields they read, which the store warns about when one is invalid. */
	readonly unverified: ReadonlySet<string>;
	/** Checks `paths` and shows what is wrong, which the store asks for a field whose bound props changed: see {@link DerivedStore.props}. */
	readonly validate?: (paths: readonly string[]) => Promise<unknown>;
}

/**
 * The derived results of one form, read by id.
 *
 * @remarks It forgets what it held when the generation of the form it reads has changed, which is a reset of the form
 * whether or not a runtime is mounted to see it.
 */
export interface DerivedStore {
	/** The result of the derivation `id`, or `undefined` when the form lists none. */
	readonly get: (id: string) => DerivedResult | undefined;
	/** See `FormRuntime.getServerDerived`. */
	readonly getServer: (id: string) => DerivedResult | undefined;
	/** See `FormRuntime.retryDerived`. */
	readonly retry: (id: string) => void;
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
	/**
	 * Tells the store that the values or what takes part in the form changed, so a run that the change overtook is aborted at
	 * once instead of at the next read.
	 *
	 * @remarks
	 * It computes no derivation nobody was running: only a run in flight or waiting is compared with the inputs it would
	 * have now. What only a read decides is left to the next `get`, but for the fields that take part, hold a value and
	 * bind a key (see {@link DerivedStore.valueSchema}): it reads what they bind, as their renderer does, to check them again when it
	 * changed and the user has been in them or they show an error.
	 *
	 * A run is also aborted when the form knows who reads its derivation and none of them takes part: the elements that bind a
	 * prop to it are all hidden (or in a skipped step), and so are the derivations that read it through them. A derivation
	 * nobody in the form reads, which an action or the debugger may, is never aborted this way.
	 */
	invalidate(): void;
	/**
	 * The value schema of a field with the keys its element binds to derivations resolved (see {@link boundValueProps}).
	 *
	 * @remarks
	 * Only a field that holds a value, takes part and binds a key waits: a chart bound to a result never delays a check. A
	 * field that is hidden or disabled while it waits stops waiting. `settled` also rejects with `ValidationSuperseded` when
	 * the form is reset or unmounted meanwhile, and so does a read before the store is mounted of a derivation that runs
	 * over time, whose list is unknown: the check is overtaken rather than judged by an empty list. Both reject or throw
	 * with the error of a value declaration that throws.
	 */
	readonly valueSchema: BoundValueSchemas;
	/**
	 * Keeps the fields of the form with a bound default at what their derivations answer, and makes the checks of the
	 * container wait for those a field they judge is still waiting for: see {@link createBoundDefaults}.
	 *
	 * @remarks
	 * A form with no such field is left as it is. A check of a field waits while the derivation that writes it, or one of
	 * the options that judge it, is `pending`, a debounce included, unless the user has taken the field over, and is given
	 * up when the form is reset or unmounted meanwhile. Before the store is mounted nothing is `pending`, so a check judges
	 * the value the field holds.
	 */
	bindDefaults(container: ContainerInternals, start: BoundDefaultsStart): void;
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

/** A call of `derive` in flight: aborted when its answer is no longer wanted. */
interface Run {
	readonly controller: AbortController;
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
	/** A pass that only reads: it holds nothing, releases nothing, logs nothing and starts nothing, so it tells what the inputs are now. */
	readonly dry: boolean;
	/**
	 * A dry pass over the form as it was before mount: it reads nothing the store has held, cached or answered since. It
	 * does log a failure, as a server render reads by this pass alone.
	 */
	readonly beforeMount?: boolean;
	/** Whether something that takes part reads `id`, so a run of it is worth asking for. */
	readonly wanted: (id: string) => boolean;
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
			if (reason === 'timeout') return 'ended its own request when the signal it passed timed out.';
			if (reason === 'aborted') return 'ended its own request when the signal it passed was aborted.';
			if (reason === 'inputSchema') return 'has an input schema that threw instead of answering.';
			if (reason === 'outputSchema') return 'has an output schema that threw instead of answering.';
			if (reason === 'promise') return 'returned a promise but is not declared async: true.';
			return 'failed with derivationFailed: derive threw or rejected.';
		default:
			return `failed with ${issue.type}${at}.`;
	}
};

/** The result of an asynchronous derivation read before the form is mounted. */
const UNMOUNTED: DerivedResult = Object.freeze({ status: 'idle', reason: 'unmounted' });

/** The result of an asynchronous derivation that nothing taking part reads, with no settled result for its inputs. */
const HIDDEN: DerivedResult = Object.freeze({ status: 'idle', reason: 'hidden' });

/**
 * Tells the application about an answer that was applied, and logs what a listener of it throws.
 *
 * @remarks The answer is applied from a promise nobody awaits, so an error left to propagate would be an unhandled rejection
 * and would skip what comes after: the lane's next run and the checks that wait.
 */
const announce = (tell: () => void): void => {
	try {
		tell();
	} catch (error) {
		logger.error('A subscriber failed while a derived answer was applied.', loggableError(error));
	}
};

const sameAs = (previous: DerivedResult, next: DerivedResult): boolean => sameContent(previous, next);

/** For a pass that starts nothing. */
const noneWanted = (): boolean => false;

/** A result with no inputs it was computed from, because something it reads decided it before it could run. */
const blocked = (result: DerivedResult): Held => ({ inputs: undefined, result });

/**
 * Holds the results of a form's derivations, computed when they are asked for and not before.
 *
 * @remarks
 * Nothing runs until `get` is called, so a derivation nobody reads is never called. A derivation that runs over time is
 * not asked either while the elements that bind it, and the derivations that read it, are all hidden: a read then gives
 * the settled answer it has for the inputs of now, else `idle` (reason `hidden`). One `get` resolves the derivations it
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

	const bound = options.elements ? boundIdsOf(options.elements.steps, options.elements.registry) : undefined;
	const dependents = new Map<string, string[]>();
	for (const entry of entries.values()) {
		for (const source of Object.values(entry.inputs)) {
			if (isDerivedReference(source))
				dependents.set(source.$from, [...(dependents.get(source.$from) ?? []), entry.id]);
		}
	}

	/**
	 * Whether a bound element that takes part, or a derivation that is wanted, reads `id`. A derivation nothing in the form
	 * reads is wanted, since the form cannot tell who asks for it.
	 *
	 * @remarks The paths the elements read at are the ones the form's values have now, so a row that was removed reads nothing.
	 */
	const isWanted = (
		id: string,
		fields: DerivedStoreSource['participation']['fields'],
		livePaths: () => ReadonlyMap<string, readonly string[]>,
		visited = new Set<string>(),
	): boolean => {
		if (visited.has(id)) return false;
		visited.add(id);
		const reading = dependents.get(id) ?? [];
		if (!bound?.has(id) && reading.length === 0) return true;
		return (
			(bound?.has(id) === true &&
				(livePaths()
					.get(id)
					?.some((path) => !foldFieldParticipation(fields, path).hidden) ??
					false)) ||
			reading.some((reader) => isWanted(reader, fields, livePaths, visited))
		);
	};

	/** {@link isWanted} over `values` and `fields`, decided once for each derivation. */
	const wantedOver = (
		values: unknown,
		{ fields, skippedSteps }: DerivedStoreSource['participation'],
	): Pass['wanted'] => {
		let live: ReadonlyMap<string, readonly string[]> | undefined;
		const livePaths = (): ReadonlyMap<string, readonly string[]> =>
			(live ??= options.elements
				? boundReaderPaths(
						options.elements.steps,
						values as Record<string, unknown>,
						options.elements.registry,
						skippedSteps,
					)
				: new Map());
		const known = new Map<string, boolean>();
		return (id) => {
			let wanted = known.get(id);
			if (wanted === undefined) known.set(id, (wanted = isWanted(id, fields, livePaths)));
			return wanted;
		};
	};

	const lanes = new Map<string, Lane>();
	const cache = createDerivationCache();
	let mounted = false;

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
		for (const entry of entries.values()) {
			if (options.registry.get(entry.$type)?.async === true && held.get(entry.id)?.result.status !== 'ready') {
				held.delete(entry.id);
			}
		}
		pass = undefined;
	};

	/** The checks waiting for a result: each is asked again whenever a result may have settled, and told when it is given up. */
	const waiting = new Set<(givenUp?: boolean) => void>();
	const wake = (givenUp?: boolean): void => {
		for (const check of waiting) check(givenUp);
	};

	/**
	 * Settles when `pending` says no, which a later change may undo before the waiter resumes, so it asks again; rejects with `ValidationSuperseded` when the wait is given up: by a reset, an
	 * unmount or `signal`, at once if it has aborted already.
	 */
	const until = (pending: () => boolean, signal?: AbortSignal): Promise<void> =>
		new Promise<void>((settle, giveUp) => {
			if (signal?.aborted) return giveUp(new ValidationSuperseded());
			const abort = (): void => check(true);
			const check = (givenUp?: boolean): void => {
				if (!givenUp && pending()) return;
				waiting.delete(check);
				signal?.removeEventListener('abort', abort);
				if (givenUp) giveUp(new ValidationSuperseded());
				else settle();
			};
			waiting.add(check);
			signal?.addEventListener('abort', abort);
		});

	let defaults: BoundDefaults | undefined;

	const reset = (): void => {
		held = new Map();
		lastValues = new Map();
		pass = undefined;
		cache.clear();
		releaseAll();
		wake(true);
	};

	const callDerive = <TRegistration extends AnyDerivationRegistration>(
		entry: FormDerivationInput,
		registration: TRegistration,
		wanted: { readonly inputs: Record<string, unknown>; readonly parsed: unknown },
		controller: AbortController,
		thrown: unknown[],
	): DerivationRun<TRegistration> =>
		answerDerivation(registration, { id: entry.id, $type: entry.$type }, wanted.parsed, {
			config: options.configs?.has(entry.id) ? options.configs.get(entry.id) : ownKeysOf(entry),
			inputs: wanted.inputs,
			signal: controller.signal,
			fetch: derivationFetch(options.fetch, { origins: options.origins, signal: controller.signal }),
			onThrow: (error) => thrown.push(error),
		});

	/** A pass over the form as it is now that changes nothing and starts nothing. */
	const dryPass = (): Pass => {
		const { values, participation } = options.read();
		return {
			values,
			fields: participation.fields,
			results: new Map(),
			visiting: new Set(),
			dry: true,
			wanted: wantedOver(values, participation),
		};
	};

	/** The inputs the derivation `id` would be asked now, or `undefined` when it could not run: read with no effect on what is held. */
	const inputsNow = (id: string): Record<string, unknown> | undefined => {
		const entry = entries.get(id);
		if (!entry) return undefined;
		const dry = dryPass();
		dry.visiting.add(id);
		return plan(entry, dry).inputs;
	};

	const stillAsks = (id: string, inputs: Record<string, unknown>): boolean => {
		const now = inputsNow(id);
		return now !== undefined && sameContent(now, inputs);
	};

	/**
	 * Holds `run` as the one in flight of its lane, and applies its answer when it settles if it is still wanted.
	 *
	 * @remarks
	 * The bound defaults follow the answer before the waiting checks are woken, since a default it writes may start a
	 * derivation they have to wait for too. The subscribers are told after the lane is settled and the checks are woken.
	 */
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
			sync();
			let applied = false;
			if (!run.controller.signal.aborted && !stillAsks(entry.id, run.inputs)) {
				held.delete(entry.id);
				pass = undefined;
			} else if (!run.controller.signal.aborted) {
				const settled = withLastValue(entry.id, answer);
				held.set(entry.id, { inputs: run.inputs, result: settled });
				if (settled.status === 'ready') {
					lastValues.set(entry.id, settled.value);
					if (run.key !== undefined) cache.write(entry.id, run.key, settled.value);
				}
				logFailure(entry, settled, thrown);
				pass = undefined;
				applied = true;
				announce(() => defaults?.follow());
			}
			pump(lane);
			wake();
			if (applied) {
				announce(() => {
					options.onChange();
					recheck();
				});
			}
		});
	};

	/** Starts the newest wanted inputs of a lane once nothing runs in it, which keeps the runs of one derivation from overlapping. */
	function pump(lane: Lane): void {
		const { wanted } = lane;
		if (lane.running || lane.timer !== undefined || !wanted) return;
		lane.wanted = undefined;
		if (!stillAsks(wanted.entry.id, wanted.inputs)) {
			held.delete(wanted.entry.id);
			pass = undefined;
			return;
		}
		const controller = new AbortController();
		const thrown: unknown[] = [];
		const outcome = callDerive(wanted.entry, wanted.registration, wanted, controller, thrown);
		track(
			wanted.entry,
			lane,
			{ controller, inputs: wanted.inputs, key: wanted.key },
			Promise.resolve(outcome),
			thrown,
		);
	}

	/** Ends the wait for quiet of a lane, and starts the inputs that waited for it. */
	const endWait = (lane: Lane): void => {
		clearTimeout(lane.timer);
		lane.timer = undefined;
		lane.burstStart = undefined;
		pump(lane);
	};

	/** Starts the wait for quiet, which each change of the inputs restarts and `maxWait` caps from the first change. */
	const wait = (lane: Lane, debounce: Debounce): void => {
		const now = Date.now();
		lane.burstStart ??= now;
		const delay = debounceDelay(debounce, lane.burstStart, now);
		clearTimeout(lane.timer);
		lane.timer = setTimeout(() => endWait(lane), delay);
	};

	/** Asks for an answer for `wanted`, which is `pending` until it arrives. */
	const schedule = (lane: Lane, wanted: Wanted): Held => {
		lane.running?.controller.abort();
		lane.wanted = wanted;
		if (wanted.entry.debounce === undefined) pump(lane);
		else wait(lane, wanted.entry.debounce);
		return {
			inputs: wanted.inputs,
			result: withLastValue(wanted.entry.id, { status: 'pending', value: undefined }),
		};
	};

	/**
	 * What the derivation is, over the pass: its inputs resolved, and the result they give.
	 *
	 * @remarks
	 * Its own field inputs are read first, and one that is absent decides the result before any derivation it reads is
	 * resolved, so an asynchronous upstream is not started for a dependent that cannot run. A dry pass changes nothing the
	 * store holds, and answers an asynchronous derivation with `pending` where a read would start its run.
	 *
	 * A run nothing wants is not started: the read gives the result held, and no inputs with it, so a later read that
	 * wants it compares nothing and asks. A held `pending` result has no run behind it by then, and reads as `hidden`.
	 */
	const plan = (entry: FormDerivationInput, current: Pass): Computation => {
		const registration = options.registry.get(entry.$type);
		const derivation = { id: entry.id, $type: entry.$type };
		const report = (result: DerivedResult, thrown: readonly unknown[] = []): void => {
			if (!current.dry || current.beforeMount) logFailure(entry, result, thrown);
		};
		const drop = (): void => {
			if (!current.dry) release(entry.id);
		};
		const keepLast = (result: DerivedResult): DerivedResult =>
			current.beforeMount ? result : withLastValue(entry.id, result);
		if (!registration) {
			const result: DerivedResult = {
				status: 'error',
				value: undefined,
				issues: [derivationIssue('derivationFailed', derivation, { reason: 'unregistered' })],
			};
			report(result);
			return blocked(result);
		}
		const inputs: Record<string, unknown> = {};
		const derived: Array<[string, { readonly $from: string; readonly path?: string }]> = [];
		for (const [name, source] of Object.entries(entry.inputs)) {
			if (isDerivedReference(source)) {
				derived.push([name, source]);
				continue;
			}
			const path = resolveFieldRef(source);
			const state = foldFieldParticipation(current.fields, path);
			inputs[name] =
				path === '' || state.hidden || state.disabled ? undefined : getValueAtPath(current.values, path);
		}
		if (Object.values(inputs).some(isAbsent)) return blocked(ABSENT);
		const upstream: DerivedResult[] = [];
		const upstreamIds: string[] = [];
		const upstreamNames: string[] = [];
		const pathIssues: DerivationIssue[] = [];
		for (const [name, source] of derived) {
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
				keepLast({
					status: 'error',
					value: undefined,
					issues: failed.map((id) => derivationIssue('upstreamFailed', derivation, { upstream: id })),
				}),
			);
		}
		if (stop === 'pending') return blocked(keepLast({ status: 'pending', value: undefined }));
		if (pathIssues.length > 0) {
			const result = keepLast({ status: 'error', value: undefined, issues: pathIssues });
			report(result);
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
			if (refused.length > 0) return blocked({ status: 'idle', reason: 'invalid', issues: refused });
			const hidden = upstream.some((result) => result.status === 'idle' && result.reason === 'hidden');
			return blocked(hidden ? HIDDEN : ABSENT);
		}

		const before = current.beforeMount ? undefined : held.get(entry.id);
		if (before?.inputs && sameContent(before.inputs, inputs)) return before;
		const prepared = prepareInputs(registration, derivation, inputs);
		if (!prepared.ready) {
			drop();
			report(prepared.result);
			return { inputs, result: prepared.result };
		}
		if (registration.async !== true) {
			const thrown: unknown[] = [];
			const result = keepLast(
				callDerive(entry, registration, { inputs, parsed: prepared.inputs }, new AbortController(), thrown),
			);
			drop();
			if (result.status === 'ready' && !current.dry) lastValues.set(entry.id, result.value);
			report(result, thrown);
			return { inputs, result };
		}
		const key = exactKey(inputs);
		const kept = key === undefined || current.beforeMount ? undefined : cache.read(entry.id, key);
		if (kept) {
			drop();
			if (!current.dry) lastValues.set(entry.id, kept.value);
			return { inputs, result: { status: 'ready', value: kept.value } };
		}
		if (!mounted || current.beforeMount) {
			drop();
			return { inputs, result: UNMOUNTED };
		}
		if (current.dry) return { inputs, result: keepLast({ status: 'pending', value: undefined }) };
		if (!current.wanted(entry.id)) {
			return blocked(HIDDEN);
		}
		return schedule(laneOf(entry.id), { entry, registration, inputs, parsed: prepared.inputs, key });
	};

	/** What `plan` decides, and a lane released when nothing can run: something it reads is not ready, or it is not wanted. */
	const compute = (entry: FormDerivationInput, current: Pass): Computation => {
		const computed = plan(entry, current);
		if (computed.inputs === undefined && !current.dry) release(entry.id);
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
			if (!current.dry) logFailure(entry, result, []);
			return result;
		}
		current.visiting.add(id);
		const { inputs, result: computed } = compute(entry, current);
		current.visiting.delete(id);
		if (current.dry) {
			current.results.set(id, computed);
			return computed;
		}
		const previous = held.get(id)?.result;
		const result = previous !== undefined && sameAs(previous, computed) ? previous : computed;
		held.set(id, { inputs, result });
		current.results.set(id, result);
		return result;
	}

	let serverPass: Pass | undefined;
	const getServer = (id: string): DerivedResult | undefined => {
		if (!serverPass) {
			const { values, participation } = options.readServer();
			const { fields } = participation;
			serverPass = {
				values,
				fields,
				results: new Map(),
				visiting: new Set(),
				dry: true,
				beforeMount: true,
				wanted: noneWanted,
			};
		}
		return resolve(id, serverPass);
	};

	const sync = (): void => {
		const { generation } = options.read();
		const last = seen;
		seen = generation;
		if (last !== undefined && last !== generation) reset();
	};

	const get = (id: string): DerivedResult | undefined => {
		sync();
		const source = options.read();
		const { fields } = source.participation;
		if (!pass || pass.values !== source.values || pass.fields !== fields) {
			const wanted = wantedOver(source.values, source.participation);
			pass = { values: source.values, fields, results: new Map(), visiting: new Set(), dry: false, wanted };
		}
		return resolve(id, pass);
	};

	/**
	 * Drops the error held for `id` and those held for the derivations it reads, and asks again.
	 *
	 * @remarks
	 * What counts is the result of now, read in a dry pass: what `id` reads may have failed, or an input been cleared,
	 * since anybody last read it. The errors are all dropped before any is asked, so a derivation that only failed with one
	 * of them finds it `pending` rather than failed, and each is asked once however many of them read it. The wait of a
	 * `debounce` is for typing, so a retry ends it at once.
	 */
	const retry = (id: string): void => {
		sync();
		const now = dryPass();
		if (resolve(id, now)?.status !== 'error') return;
		const failed = new Set<string>();
		const collect = (at: string): void => {
			if (failed.has(at) || now.results.get(at)?.status !== 'error') return;
			failed.add(at);
			for (const source of Object.values(entries.get(at)!.inputs)) {
				if (isDerivedReference(source)) collect(source.$from);
			}
		};
		collect(id);
		for (const at of failed) held.delete(at);
		pass = undefined;
		get(id);
		for (const at of failed) {
			const lane = lanes.get(at);
			if (lane?.timer !== undefined) endWait(lane);
		}
		options.onChange();
	};

	const props = (element: object): Readonly<Record<string, unknown>> | undefined => {
		const registration = options.elements?.registry.get(String((element as { $type?: unknown }).$type));
		return registration?.bindable?.length
			? boundValueProps(registration, element as Readonly<Record<string, unknown>>, get)
			: undefined;
	};

	/** Whether `id` is unanswered only because the store is not mounted, so its list is unknown rather than empty. */
	const awaitsMount = (id: string): boolean => {
		const result = mounted ? undefined : get(id);
		if (result?.status !== 'idle') return false;
		return (
			result.reason === 'unmounted' ||
			Object.values(entries.get(id)!.inputs).some(
				(source) => isDerivedReference(source) && awaitsMount(source.$from),
			)
		);
	};

	/** The fields that hold a value, take part and bind a key, at the paths the form's values have now. */
	const boundFieldsNow = (source: DerivedStoreSource) =>
		options.elements && bound?.size
			? boundFields(
					options.elements.steps,
					source.values as Record<string, unknown>,
					options.elements.registry,
				).filter(({ path }) => {
					const state = foldFieldParticipation(source.participation.fields, path);
					return !state.hidden && !state.disabled;
				})
			: [];

	const resolvedProps = new Map<string, object>();

	/**
	 * Asks for a check of the fields whose bound props changed, when the user has been in them or they show an error.
	 *
	 * @remarks
	 * A field that was never in focus shows nothing yet, as a dependent field of a rule does not: it is checked when the user
	 * gets there or submits. The first time a field is seen only records what it holds.
	 */
	const recheck = (): void => {
		const source = options.read();
		const changed: string[] = [];
		for (const { element, path } of boundFieldsNow(source)) {
			const now = props(element);
			const before = resolvedProps.get(path);
			if (now) resolvedProps.set(path, now);
			if (before && now !== before && (source.errors?.[path] || isMarked(source.touched ?? {}, path))) {
				changed.push(path);
			}
		}
		const { validate } = options;
		if (validate && changed.length > 0) {
			validate(changed).catch(() => logger.error('Checking a field again after its options changed failed.'));
		}
	};

	/** The derivations a check of the field waits for: those its element binds, none while the field takes no part. */
	const awaited = (element: object, fieldPath: string): readonly string[] => {
		const { hidden, disabled } = foldFieldParticipation(options.read().participation.fields, fieldPath);
		return hidden || disabled ? [] : boundIds(element, options.elements!.registry);
	};
	const isPending = (id: string): boolean => get(id)?.status === 'pending';

	const valueSchema: BoundValueSchemas = {
		now(element, fieldPath) {
			if (!props(element)) return undefined;
			sync();
			const ids = awaited(element, fieldPath);
			return ids.some(awaitsMount) || ids.some(isPending)
				? 'pending'
				: boundValueSchema(element, props(element)!);
		},
		async settled(element, fieldPath, signal) {
			if (!props(element)) return undefined;
			sync();
			const pending = (): boolean => awaited(element, fieldPath).some(isPending);
			for (;;) {
				if (awaited(element, fieldPath).some(awaitsMount)) throw new ValidationSuperseded();
				if (!pending()) return boundValueSchema(element, props(element)!);
				await until(pending, signal);
			}
		},
	};

	return {
		get,
		getServer,
		retry,
		valueSchema,
		bindDefaults(container, start) {
			if (!options.elements) return;
			const followed = createBoundDefaults(
				{
					steps: options.elements.steps,
					registry: options.elements.registry,
					entries,
					get,
					sync,
					read: options.read,
					awaitsMount,
				},
				container,
				start,
			);
			if (!followed) return;
			defaults = followed;
			container.bind({
				follow: followed.follow,
				reset: followed.reset,
				written: followed.written,
				settle(names, exact, signal) {
					sync();
					const pending = () => followed.writers(names, exact).some(isPending);
					return pending() ? until(pending, signal) : undefined;
				},
			});
		},
		sync,
		invalidate() {
			sync();
			const { values, participation } = options.read();
			const wanted = wantedOver(values, participation);
			for (const [id, lane] of lanes) {
				const running = lane.running?.controller.signal.aborted ? undefined : lane.running;
				if (!lane.wanted && !running) continue;
				const now = wanted(id) ? inputsNow(id) : undefined;
				if (now === undefined) {
					release(id);
				} else if (running && !sameContent(now, running.inputs)) {
					running.controller.abort();
				} else {
					continue;
				}
				held.delete(id);
				pass = undefined;
			}
			wake();
			recheck();
		},
		mount() {
			mounted = true;
			forgetUnfinished();
			defaults?.follow();
			recheck();
			return () => {
				mounted = false;
				releaseAll();
				forgetUnfinished();
				wake(true);
			};
		},
	};
}
