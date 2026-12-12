import type {
	ActionConfigBase,
	ActionDispatchInput,
	ActionDispatchResult,
	ActionExecutionResult,
	ActionSequenceEntry,
	AnyActionRegistration,
	Debounce,
	ParsedAction,
	ParsedActionSequence,
	TriggerItem,
} from './types.js';
import { formatIssuePath, repeatedIdentityIssues, type NodeLookup } from '@schema-engine/registry';
import { resolveDebounce } from './debounce.js';
import { loggableError, logger } from './logger.js';
import { actionIdentities } from './parse-actions.js';

type MetadataContext = { metadata?: Record<string, unknown> };

function isMetadataContext(value: unknown): value is MetadataContext {
	return typeof value === 'object' && value !== null;
}

function isGroup<T extends ActionConfigBase>(entry: ActionSequenceEntry<T>): entry is readonly T[] {
	return Array.isArray(entry);
}

/**
 * Whether `error` is an `AbortError`, which is what `fetch` and a cancelled `AbortSignal` reject with.
 *
 * @remarks
 * Read by `name` on any object and never by `instanceof Error`, which is false for an error created in another realm
 * (an iframe, a `vm` context). A dispatcher reports an action that throws one after its signal aborted as `cancelled`; an
 * action that catches errors itself calls this to rethrow that one, so it is cancelled and not a failure. A `name` that
 * throws when it is read (an accessor, a proxy) makes the error no `AbortError`, so a hostile rejection is reported as the
 * failure it is and never rejects the dispatch.
 */
export function isAbortError(error: unknown): boolean {
	if (typeof error !== 'object' || error === null) return false;
	try {
		return 'name' in error && error.name === 'AbortError';
	} catch {
		return false;
	}
}

function isCancellation(error: unknown, signal: AbortSignal): boolean {
	return signal.aborted && isAbortError(error);
}

type ActionMatch = { runs: false; superseded?: true } | { runs: true; item: TriggerItem };

const NO_MATCH: ActionMatch = { runs: false };

/** What a dispatcher asks of its owner, and what it tells it about the runs it detached from their dispatch. */
export interface ActionDispatcherOptions<TBaseContext = unknown, TTrigger = string> {
	/**
	 * Receives the result of each debounced run when it settles.
	 *
	 * @remarks
	 * A debounced run is detached from the `dispatch` that armed it, so its result cannot be in that promise. A run that was
	 * aborted before it settled (superseded, cancelled, or cut off by the signal of its dispatch) reports nothing.
	 */
	onResults?: (results: ActionDispatchResult[], trigger: TTrigger) => void | Promise<void>;
	/**
	 * Combines the context of a debounced run that was replaced before it finished with the context of the run that replaces it.
	 *
	 * @remarks
	 * A debounced item keeps only its newest run, which runs with the context of the newest dispatch, so what the
	 * runs before it carried would be lost. This receives the context of the run being replaced and the context of
	 * the new one and returns the context the surviving run uses, so a context that lists what happened meanwhile
	 * can add the lists up. One rule decides when: a run replaced before it finished passes its context on, whether it
	 * was still waiting (a newer dispatch arrived), had fired and was queued behind an earlier run of its lane (a newer
	 * run fired), or was in flight (a newer run fired and aborted it). A run that finished, and a run that a cancel or the
	 * signal of its dispatch had already aborted, passes nothing on: the next run starts with its own context. Without
	 * this option the newest context is used as it is. A throw rejects the dispatch that replaced a waiting run; it
	 * cannot reject anything when a run fires, so it is logged there and the newest context is used as it is.
	 */
	mergeContext?: (replaced: TBaseContext, next: TBaseContext) => TBaseContext;
}

/**
 * The runs of one entry and lane key, one at a time.
 *
 * @remarks
 * A lane exists only while it has work: {@link ActionDispatcher} drops it from its entry's map once nothing is queued,
 * pending or in flight, so the map does not grow with every lane key a caller uses (field paths, array rows).
 */
interface Lane<TBaseContext, TTrigger> {
	/** The entry's map of lanes, and the key this lane has in it. */
	readonly owner: Map<string, Lane<TBaseContext, TTrigger>>;
	readonly key: string;
	readonly queue: Array<() => Promise<void>>;
	running: boolean;
	/** The run in flight; `debounced` names the item and the context of a debounced run, and is absent for a plain run, which has no context to pass on. */
	active?: {
		readonly controller: AbortController;
		readonly debounced?: { readonly source: string; readonly context: TBaseContext };
	};
	/** Debounced runs that fired and wait their turn, by source: a newer fire supersedes the older. */
	readonly queued: Map<string, QueuedRun<TBaseContext>>;
	/** Debounced runs whose wait has not ended, by source. */
	readonly pending: Map<string, PendingRun<TBaseContext, TTrigger>>;
}

interface QueuedRun<TBaseContext> {
	readonly controller: AbortController;
	readonly context: TBaseContext;
}

interface PendingRun<TBaseContext, TTrigger> {
	readonly firstAt: number;
	/** The run the wait ends with, which a newer dispatch of the same item replaces or merges into. */
	readonly run: DebouncedRun<TBaseContext, TTrigger>;
	/** Drops the run without running it, and lets its lane go when that was all it held. */
	cancel: () => void;
	/** Drops the run without running it and keeps its lane, for the caller that goes on to use it. */
	drop: () => void;
	/** Starts the run now. `detach` frees it from the signal of the dispatch that armed it. */
	fire: (detach: boolean) => Promise<void>;
}

/**
 * What a debounced run needs once its wait ends, captured from the dispatch that armed it.
 *
 * @remarks Holds no registration: the run looks its handler up when it starts, as every run does.
 */
interface DebouncedRun<TBaseContext, TTrigger> {
	readonly action: ParsedAction;
	readonly trigger: TTrigger;
	readonly context: TBaseContext;
	readonly triggeredBy: ActionConfigBase | undefined;
	readonly sequenceIndex: number;
	readonly outer: AbortSignal | undefined;
}

/**
 * Dispatches actions in sequence, allowing groups to execute concurrently.
 *
 * @remarks
 * The registry is any {@link NodeLookup}: a `createRegistry` or `createMutableRegistry` result from
 * `@schema-engine/registry`, or `{ get }` over a store of your own. The context and trigger types are inferred from the
 * registrations, which fix them through `defineAction<Context, Trigger>()`. The dispatcher calls only `get`, when
 * each run starts, so a mutable registry may gain or replace registrations after the dispatcher is built, also by an
 * earlier action of the same sequence.
 *
 * The dispatcher holds state for the one reason that order needs it. Each parsed entry has a serial lane, and so has each
 * `lane` key a caller passes beside it: runs in one lane never overlap and start in the order they were asked for, so a
 * run that ignores its signal still finishes before the next starts. A trigger item with `debounce` waits for quiet in
 * a timer the dispatcher owns; see {@link ActionDispatcher.flush} and {@link ActionDispatcher.cancel}. Nothing else needs
 * ending: a lane lives only while it has work, so the owner that ends calls `cancel` and lets the dispatcher go.
 */
export class ActionDispatcher<TBaseContext = unknown, TTrigger = string> {
	private readonly lanes = new WeakMap<object, Map<string, Lane<TBaseContext, TTrigger>>>();
	/** The lanes that run or hold a queued run, so `cancel` can reach them. */
	private readonly busy = new Set<Lane<TBaseContext, TTrigger>>();
	/** Every debounced run still waiting, so `flush` and `cancel` can reach them. */
	private readonly waiting = new Set<PendingRun<TBaseContext, TTrigger>>();
	/** Frees each debounced run, queued or in flight, that still follows the signal of the dispatch that armed it, so `flush` can reach it. */
	private readonly attached = new Set<() => void>();

	constructor(
		private readonly registry: NodeLookup<AnyActionRegistration<TBaseContext, TTrigger>>,
		private readonly options: ActionDispatcherOptions<TBaseContext, TTrigger> = {},
	) {}

	/**
	 * Runs the entries that answer `trigger`, in sequence, and resolves to their results.
	 *
	 * @remarks
	 * An entry's run starts in its lane: it waits for the entry's earlier runs, and an immediate item never overtakes one in
	 * flight. A debounced item (`debounce` on the item that matched) arms a timer and keeps only its newest pending run; the
	 * run is not part of the sequence, so it adds no result and its `shouldContinue: false` stops only itself. Whether an
	 * item is debounced is read from the item, so an entry an earlier action registers keeps its debounce, and the handler
	 * is looked up when the run starts: a registration replaced meanwhile runs, and one removed is reported to `onResults`
	 * as a missing handler. Its timer is
	 * armed when the dispatch starts, before any earlier entry is awaited, so a `flush` right after sees it even while an
	 * earlier entry is still running; a plain entry waits for the entries before it. When it
	 * fires while a run it started earlier is in flight, that run's signal is aborted and the newest starts after it settled.
	 * A member of a group is never debounced: it runs at once, since members share one cancellation.
	 *
	 * A sequence in which two entries share an `id` is refused, with an `Error` that names every repeat, before any handler starts
	 * or timer is armed, so the promise rejects and nothing ran. Results are reported by `actionId`, so the entries of one
	 * dispatch must tell them apart. A {@link ParsedActionSequence} is a plain array, which a caller can assemble from lists it
	 * parsed one by one, and each parse only sees its own list. {@link parseActions} reports a repeat in an authored
	 * document as an issue with its path, so one that reaches the dispatcher is a bug of whoever composed the sequence, not a
	 * mistake of the document: it is thrown, not returned as a result, because no result of the sequence could be told apart.
	 *
	 * An action that awaits a dispatch reaching its own entry and lane deadlocks: runs of one lane never overlap, so the
	 * inner run waits for the outer run, which waits for it. Do not await such a dispatch from a handler; start it with
	 * `void`, give it another `lane`, or let its entry answer another trigger.
	 */
	async dispatch<TConfig extends ActionConfigBase>({
		actions,
		trigger,
		context,
		metadata,
		triggeredBy,
		lane: laneKey = '',
		accept,
		signal: outer,
	}: ActionDispatchInput<TConfig, TBaseContext, TTrigger>): Promise<ActionDispatchResult[]> {
		if (!actions?.length) return [];
		const repeated = repeatedIdentityIssues(actionIdentities(actions), { label: 'Action id' });
		if (repeated.length > 0) {
			throw new Error(
				`The sequence repeats an action id, so its results could not be told apart. ${repeated.map((issue) => `${formatIssuePath(issue.path)}: ${issue.message}`).join(' ')}`,
			);
		}
		if (outer?.aborted) return [];
		const enhancedContext = metadata ? this.mergeMetadata(context, metadata) : context;
		const results: ActionDispatchResult[] = [];
		const detached = new Set<number>();
		const matches = actions.map((entry) =>
			(isGroup(entry) ? entry : [entry]).map((action) => {
				const match = this.match(action, trigger, accept);
				if (!match.runs && match.superseded) this.supersede(action, laneKey, String(trigger));
				return match;
			}),
		);
		for (const [sequenceIndex, entry] of actions.entries()) {
			if (isGroup(entry)) continue;
			const match = matches[sequenceIndex]![0]!;
			if (!match.runs || match.item.debounce === undefined) continue;
			detached.add(sequenceIndex);
			this.arm(
				this.laneOf(entry, laneKey),
				{
					action: entry,
					trigger,
					context: enhancedContext,
					triggeredBy,
					sequenceIndex,
					outer,
				},
				match.item.debounce,
			);
		}
		for (const [sequenceIndex, entry] of actions.entries()) {
			if (detached.has(sequenceIndex)) continue;
			if (outer?.aborted) {
				results.push(...this.skippedMembers(entry, matches[sequenceIndex]!, sequenceIndex));
				continue;
			}
			const controller = new AbortController();
			const abortWithOuter = () => controller.abort(outer?.reason);
			outer?.addEventListener('abort', abortWithOuter, { once: true });
			const run = async (
				action: ParsedAction<TConfig>,
				groupIndex?: number,
			): Promise<ActionDispatchResult | undefined> => {
				const match = matches[sequenceIndex]![groupIndex ?? 0]!;
				if (!match.runs) return undefined;
				const registration = this.registry.get(action.$type);
				if (!registration) return this.unregistered(action, sequenceIndex, groupIndex);
				const lane = this.laneOf(action, laneKey);
				return this.enqueue(lane, async () => {
					if (controller.signal.aborted) {
						return outer?.aborted ? this.skipped(action, sequenceIndex, groupIndex) : undefined;
					}
					return this.within(lane, controller, undefined, () =>
						this.execute(action, registration, {
							trigger,
							context: enhancedContext,
							triggeredBy,
							controller,
							sequenceIndex,
							groupIndex,
						}),
					);
				});
			};
			let groupResults: Array<ActionDispatchResult | undefined>;
			try {
				groupResults = isGroup(entry) ? await Promise.all(entry.map(run)) : [await run(entry)];
			} finally {
				outer?.removeEventListener('abort', abortWithOuter);
			}
			const executed = groupResults.filter((result): result is ActionDispatchResult => result !== undefined);
			results.push(...executed);
			if (executed.some((result) => !result.success && result.shouldContinue === false)) break;
		}
		return results;
	}

	/**
	 * Starts every pending debounced run now, and resolves once they have settled and reported.
	 *
	 * @remarks
	 * For the moment the user moves on, such as leaving a step. It starts the runs and does not wait for them unless the
	 * caller awaits the promise: a caller that must not be blocked by a slow run calls it with `void`, and the entry's lane
	 * still keeps the order of the runs. A flushed run no longer follows the signal of the dispatch
	 * that armed it, so that signal's abort does not cut it off; {@link ActionDispatcher.cancel} still does. The same holds
	 * for a debounced run that had already fired, whether it waits in its lane behind a run in flight or is itself in
	 * flight: flush frees it from its dispatch signal too, so it is not lost when the dispatch ends before it settles. Each
	 * run it starts begins in its lane, so it waits for the run in flight there.
	 */
	flush(): Promise<void> {
		for (const detach of this.attached) detach();
		return Promise.all(Array.from(this.waiting, (pending) => pending.fire(true))).then(() => undefined);
	}

	/**
	 * Drops every pending debounced run and aborts the debounced runs that fired, in flight or queued.
	 *
	 * @remarks
	 * For work that is thrown away, such as a reset. It reaches only the runs the dispatcher detached from their dispatch:
	 * a plain run belongs to its `dispatch`, so it follows that dispatch's `signal` and nothing else, and a caller that
	 * throws its sequences away aborts their signals too. The dispatcher stays usable. When its owner ends, `cancel` is
	 * all there is to call: a lane lives only while it has work, and the rest is left to garbage collection.
	 */
	cancel(): void {
		for (const pending of Array.from(this.waiting)) pending.cancel();
		for (const lane of this.busy) {
			if (lane.active?.debounced) lane.active.controller.abort();
			for (const { controller } of lane.queued.values()) controller.abort();
		}
	}

	/**
	 * Whether `dispatch` would run, or report a missing handler for, at least one of the actions on this trigger.
	 *
	 * @remarks
	 * Lets a caller skip building a context for a trigger no action answers. It checks the same conditions
	 * `dispatch` does, so the two cannot disagree: pass the same `accept`. An item that `accept` supersedes runs nothing, so it
	 * does not count.
	 */
	hasMatching<TConfig extends ActionConfigBase>(
		actions: ParsedActionSequence<TConfig>,
		trigger: TTrigger,
		accept?: (item: TriggerItem) => boolean | 'supersede',
	): boolean {
		return actions.some((entry) =>
			isGroup(entry)
				? entry.some((action) => this.match(action, trigger, accept).runs)
				: this.match(entry, trigger, accept).runs,
		);
	}

	/**
	 * @remarks
	 * A parsed entry carries its own trigger items, so only they are matched. An action of an unregistered type that lists
	 * no triggers always matches, so `dispatch` can report the missing handler. The item that matched comes back so
	 * `dispatch` does not ask `accept` again. The registration does not: it is looked up when the run starts, since an
	 * earlier action of the sequence may have replaced it in a mutable registry.
	 */
	private match(
		action: ParsedAction,
		trigger: TTrigger,
		accept?: (item: TriggerItem) => boolean | 'supersede',
	): ActionMatch {
		if (action.enabled === false) return NO_MATCH;
		const registration = this.registry.get(action.$type);
		const item =
			!registration && action.triggers.length === 0
				? { trigger: String(trigger) }
				: action.triggers.find((candidate) => candidate.trigger === trigger);
		if (!item) return NO_MATCH;
		const verdict = accept ? accept(item) : true;
		if (verdict === 'supersede') return { runs: false, superseded: true };
		return verdict ? { runs: true, item } : NO_MATCH;
	}

	/** Ends the debounced run of `source` that is pending or queued in the lane, the way a newer run of it would, without making a lane. */
	private supersede(action: object, key: string, source: string): void {
		const lane = this.lanes.get(action)?.get(key);
		if (!lane) return;
		lane.pending.get(source)?.cancel();
		lane.queued.get(source)?.controller.abort();
	}

	private laneOf(action: object, key: string): Lane<TBaseContext, TTrigger> {
		let byKey = this.lanes.get(action);
		if (!byKey) {
			byKey = new Map();
			this.lanes.set(action, byKey);
		}
		let lane = byKey.get(key);
		if (!lane) {
			lane = { owner: byKey, key, queue: [], running: false, queued: new Map(), pending: new Map() };
			byKey.set(key, lane);
		}
		return lane;
	}

	/** Queues `job` behind the lane's earlier runs, and starts it at once when the lane is idle. */
	private enqueue<T>(lane: Lane<TBaseContext, TTrigger>, job: () => Promise<T>): Promise<T> {
		return new Promise<T>((resolve, reject) => {
			lane.queue.push(async () => {
				try {
					resolve(await job());
				} catch (error) {
					reject(error);
				}
			});
			void this.drain(lane);
		});
	}

	private async drain(lane: Lane<TBaseContext, TTrigger>): Promise<void> {
		if (lane.running) return;
		lane.running = true;
		this.busy.add(lane);
		try {
			for (let next = lane.queue.shift(); next; next = lane.queue.shift()) await next();
		} finally {
			lane.running = false;
			this.busy.delete(lane);
			this.release(lane);
		}
	}

	/** Forgets a lane that has no queued, pending or active run, so a later run makes a new one. */
	private release(lane: Lane<TBaseContext, TTrigger>): void {
		const idle =
			!lane.running &&
			lane.active === undefined &&
			lane.queue.length === 0 &&
			lane.queued.size === 0 &&
			lane.pending.size === 0;
		if (idle && lane.owner.get(lane.key) === lane) lane.owner.delete(lane.key);
	}

	private async within<T>(
		lane: Lane<TBaseContext, TTrigger>,
		controller: AbortController,
		debounced: { readonly source: string; readonly context: TBaseContext } | undefined,
		work: () => Promise<T>,
	): Promise<T> {
		lane.active = debounced ? { controller, debounced } : { controller };
		try {
			return await work();
		} finally {
			lane.active = undefined;
		}
	}

	/** The `skipped` results of the members of `entry` that answer the trigger, for an entry the aborted signal kept from starting. */
	private skippedMembers(
		entry: ActionSequenceEntry<ParsedAction>,
		matched: readonly ActionMatch[],
		sequenceIndex: number,
	): ActionDispatchResult[] {
		const members = isGroup(entry) ? entry : [entry];
		return members.flatMap((action, index) =>
			matched[index]!.runs ? [this.skipped(action, sequenceIndex, isGroup(entry) ? index : undefined)] : [],
		);
	}

	/** The `failed` result, logged, of a run whose action type has no registration when it starts. */
	private unregistered(
		action: ParsedAction,
		sequenceIndex: number,
		groupIndex: number | undefined,
	): ActionDispatchResult {
		const error = `No handler registered for action type: ${action.$type}`;
		logger.error(error, {
			actionId: action.id,
			...(this.registry.kind === undefined ? {} : { registry: this.registry.kind }),
		});
		return {
			actionId: action.id,
			sequenceIndex,
			...(groupIndex === undefined ? {} : { groupIndex }),
			status: 'failed',
			cancellationRequested: false,
			success: false,
			error,
			shouldContinue: true,
		};
	}

	private skipped(action: ParsedAction, sequenceIndex: number, groupIndex: number | undefined): ActionDispatchResult {
		return {
			actionId: action.id,
			sequenceIndex,
			...(groupIndex === undefined ? {} : { groupIndex }),
			status: 'skipped',
			cancellationRequested: true,
			success: false,
			error: 'The signal of the dispatch aborted before the action started',
			shouldContinue: true,
		};
	}

	/** Waits for quiet, then runs only the newest of the item's runs; `maxWait` caps the time since the first. */
	private arm(
		lane: Lane<TBaseContext, TTrigger>,
		armed: DebouncedRun<TBaseContext, TTrigger>,
		debounce: Debounce,
	): void {
		const { outer } = armed;
		if (outer?.aborted) {
			this.release(lane);
			return;
		}
		const source = String(armed.trigger);
		const earlier = lane.pending.get(source);
		const { mergeContext } = this.options;
		const run =
			earlier && mergeContext ? { ...armed, context: mergeContext(earlier.run.context, armed.context) } : armed;
		const firstAt = earlier?.firstAt ?? Date.now();
		earlier?.drop();
		const { wait, maxWait } = resolveDebounce(debounce);
		const delay = maxWait === undefined ? wait : Math.max(0, Math.min(wait, firstAt + maxWait - Date.now()));
		const timer = setTimeout(() => void pending.fire(false), delay);
		const onAbort = () => pending.cancel();
		outer?.addEventListener('abort', onAbort, { once: true });
		const pending: PendingRun<TBaseContext, TTrigger> = {
			firstAt,
			run,
			cancel: () => {
				pending.drop();
				this.release(lane);
			},
			drop: () => {
				clearTimeout(timer);
				outer?.removeEventListener('abort', onAbort);
				this.waiting.delete(pending);
				if (lane.pending.get(source) === pending) lane.pending.delete(source);
			},
			fire: (detach) => {
				pending.drop();
				return this.start(lane, source, run, detach);
			},
		};
		lane.pending.set(source, pending);
		this.waiting.add(pending);
	}

	/**
	 * Gives the run that is about to start the context of the run of the same item it replaces, when that run was replaced before it finished.
	 *
	 * @remarks
	 * A queued run is the newest of the item, and it already carries the context of the run in flight that it aborted, so it
	 * is read before that run. A run that is already aborted was cancelled, not replaced, and carries nothing.
	 */
	private carryOver(
		lane: Lane<TBaseContext, TTrigger>,
		source: string,
		run: DebouncedRun<TBaseContext, TTrigger>,
	): DebouncedRun<TBaseContext, TTrigger> {
		const { mergeContext } = this.options;
		if (!mergeContext) return run;
		const { queued, active } = lane;
		const replacedQueued = queued.get(source);
		const replaced =
			replacedQueued && !replacedQueued.controller.signal.aborted
				? replacedQueued
				: active?.debounced?.source === source && !active.controller.signal.aborted
					? active.debounced
					: undefined;
		if (!replaced) return run;
		try {
			return { ...run, context: mergeContext(replaced.context, run.context) };
		} catch (error) {
			logger.error('mergeContext failed:', loggableError(error));
			return run;
		}
	}

	/** Starts a debounced run in its lane, superseding the run of the same item in flight or queued, and reports its result. */
	private async start(
		lane: Lane<TBaseContext, TTrigger>,
		source: string,
		fired: DebouncedRun<TBaseContext, TTrigger>,
		detach: boolean,
	): Promise<void> {
		const run = this.carryOver(lane, source, fired);
		const { outer, trigger } = run;
		const controller = new AbortController();
		const abortWithOuter = () => controller.abort(outer?.reason);
		const detachFromOuter = () => {
			outer?.removeEventListener('abort', abortWithOuter);
			this.attached.delete(detachFromOuter);
		};
		if (!detach && outer) {
			if (outer.aborted) {
				this.release(lane);
				return;
			}
			outer.addEventListener('abort', abortWithOuter, { once: true });
			this.attached.add(detachFromOuter);
		}
		const queued: QueuedRun<TBaseContext> = { controller, context: run.context };
		lane.queued.get(source)?.controller.abort();
		lane.queued.set(source, queued);
		if (lane.active?.debounced?.source === source) lane.active.controller.abort();
		let result: ActionDispatchResult | undefined;
		try {
			result = await this.enqueue(lane, async () => {
				if (lane.queued.get(source) === queued) lane.queued.delete(source);
				if (controller.signal.aborted) return undefined;
				const registration = this.registry.get(run.action.$type);
				if (!registration) return this.unregistered(run.action, run.sequenceIndex, undefined);
				return this.within(lane, controller, { source, context: run.context }, () =>
					this.execute(run.action, registration, { ...run, controller }),
				);
			});
		} finally {
			detachFromOuter();
			if (lane.queued.get(source) === queued) lane.queued.delete(source);
		}
		if (!result || result.cancellationRequested || !this.options.onResults) return;
		try {
			await this.options.onResults([result], trigger);
		} catch (error) {
			logger.error('onResults failed:', loggableError(error));
		}
	}

	private async execute(
		action: ParsedAction,
		registration: AnyActionRegistration<TBaseContext, TTrigger>,
		{
			trigger,
			context,
			triggeredBy,
			controller,
			sequenceIndex,
			groupIndex,
		}: {
			trigger: TTrigger;
			context: TBaseContext;
			triggeredBy: ActionConfigBase | undefined;
			controller: AbortController;
			sequenceIndex: number;
			groupIndex?: number | undefined;
		},
	): Promise<ActionDispatchResult> {
		let result: ActionExecutionResult;
		let cancelled = false;
		let threwNonError = false;
		try {
			result = await registration.execute({
				...context,
				config: action,
				trigger,
				signal: controller.signal,
				...(triggeredBy ? { triggeredBy } : {}),
			});
		} catch (error) {
			cancelled = isCancellation(error, controller.signal);
			threwNonError = !(error instanceof Error);
			result = {
				success: false,
				error: error instanceof Error ? error.message : String(error),
				cause: error,
				shouldContinue: true,
			};
		}
		const cancellationRequested = controller.signal.aborted;
		if (!result.success && result.shouldContinue === false) controller.abort();
		const status = cancelled ? 'cancelled' : result.success ? 'succeeded' : 'failed';
		if (status === 'failed') {
			logger.warn(`Action ${action.id} failed`, {
				actionId: action.id,
				$type: action.$type,
				error: threwNonError ? 'The action threw a non-Error value' : result.error,
				...(result.cause instanceof Error ? { cause: result.cause } : {}),
			});
		}
		return {
			...result,
			actionId: action.id,
			sequenceIndex,
			...(groupIndex === undefined ? {} : { groupIndex }),
			status,
			cancellationRequested,
		};
	}

	/** @remarks Best-effort dispatch never rejects to its caller. */
	dispatchSync<TConfig extends ActionConfigBase>(input: ActionDispatchInput<TConfig, TBaseContext, TTrigger>): void {
		void this.dispatch(input).catch((error: unknown) => logger.error('dispatchSync failed:', loggableError(error)));
	}

	private mergeMetadata(context: TBaseContext, metadata: Record<string, unknown>): TBaseContext {
		if (!isMetadataContext(context)) return context;
		const existingMetadata = context.metadata;
		return {
			...context,
			metadata: {
				...(typeof existingMetadata === 'object' && existingMetadata !== null ? existingMetadata : {}),
				...metadata,
			},
		};
	}
}
