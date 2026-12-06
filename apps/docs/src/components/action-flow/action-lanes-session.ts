import { createRegistry, safeParseStandardSchema, type ReadOnlyRegistry } from '@schema-engine/registry';
import {
	ActionDispatcher,
	debounceSchema,
	defineAction,
	parseActions,
	type ActionConfigBase,
	type ActionRegistration,
	type ActionRuntimeContext,
	type Debounce,
	type ParsedActionSequence,
} from '@schema-engine/actions';
import * as z from 'zod/mini';
import { sleep, type PlaygroundSleep } from './action-playground-session';

/** Where one run of a lane is. A run ends `done`, `aborted` or `replaced`. */
export type LaneRunState = 'waiting' | 'running' | 'done' | 'aborted' | 'replaced';

export type LaneId = 'debounced' | 'plain';

export type LaneRun = { n: number; state: LaneRunState };

export type LaneSnapshot = {
	id: LaneId;
	title: string;
	description: string;
	/** The trigger item of the entry, as the workflow writes it. */
	item: string;
	runs: LaneRun[];
};

/** One change a run went through, in the order the dispatcher caused it. */
export type LaneEvent = { lane: LaneId; n: number; state: LaneRunState };

export type LanesSnapshot = {
	name: string;
	description: string;
	code: string;
	lanes: LaneSnapshot[];
	events: LaneEvent[];
	fires: number;
	phase: 'idle' | 'active';
};

export type ActionLanesOptions = {
	sleep?: PlaygroundSleep;
	/** How long a run takes, so a second fire can arrive while the first is still running. */
	slowMs?: number;
	/** The `debounce` of the debounced entry. */
	debounceMs?: number;
};

export const LANES_SLOW_MS = 1800;
export const LANES_DEBOUNCE_MS = 400;

const NAME = 'One lane per entry';
const DESCRIPTION =
	'Fire the trigger twice while a run is slow. A debounced item aborts the run in flight and starts after it settled; a plain item queues and keeps every run';

type LaneContext = { runId: number; generation: number };

type RecordConfig = ActionConfigBase<'record'>;

type RecordContext = ActionRuntimeContext<RecordConfig, LaneContext, 'change'>;

/** The options the `change` trigger takes: `debounce`, checked by the schema the actions package exports for it. */
const changeOptions = z.object({
	debounce: z.optional(
		z.custom<Debounce>((value) => safeParseStandardSchema(debounceSchema, value).success, {
			error: 'debounce must be a delay in milliseconds, or { wait, maxWait }.',
		}),
	),
});

const LANE_COPY: Record<LaneId, Pick<LaneSnapshot, 'title' | 'description'>> = {
	debounced: {
		title: 'debounced',
		description: 'Waits for quiet, keeps the newest run, aborts the run in flight',
	},
	plain: {
		title: 'plain',
		description: 'Every run waits its turn, none is dropped',
	},
};

const LANE_IDS: readonly LaneId[] = ['debounced', 'plain'];

const emptyRuns = (): Record<LaneId, LaneRun[]> => ({ debounced: [], plain: [] });

const isAbort = (error: unknown): boolean => error instanceof Error && error.name === 'AbortError';

type Listener = (snapshot: LanesSnapshot) => void;

/**
 * One workflow of two entries on one trigger, dispatched by a real `ActionDispatcher`.
 *
 * @remarks
 * Each fire is one `dispatch` of `change` with the number of the run in its context. Nothing is scripted: a run is
 * `running` when the dispatcher calls the handler, `aborted` when the handler sees its signal abort, `replaced` when the
 * dispatcher hands its context to a newer run through `mergeContext` before it started, and `done` when the handler
 * returned. The order of the events is the order the dispatcher caused them in.
 */
export class ActionLanesSession {
	readonly #sleep: PlaygroundSleep;
	readonly #slowMs: number;
	readonly #debounceMs: number;
	readonly #listeners = new Set<Listener>();
	readonly #registry: ReadOnlyRegistry<ActionRegistration<RecordConfig, LaneContext, 'change'>>;
	readonly #dispatcher: ActionDispatcher<LaneContext, 'change'>;
	readonly #actions: ParsedActionSequence<RecordConfig>;
	#runs = emptyRuns();
	#events: LaneEvent[] = [];
	#fires = 0;
	#generation = 0;
	#controller = new AbortController();

	constructor(options: ActionLanesOptions = {}) {
		this.#sleep = options.sleep ?? sleep;
		this.#slowMs = options.slowMs ?? LANES_SLOW_MS;
		this.#debounceMs = options.debounceMs ?? LANES_DEBOUNCE_MS;

		const defineRecord = defineAction<LaneContext, 'change'>();
		this.#registry = createRegistry('Action', [
			defineRecord<RecordConfig>({
				$type: 'record',
				schema: z.object({}),
				metadata: { name: 'Record', defaultTriggers: ['change'] },
				execute: (context) => this.#execute(context),
			}),
		]);
		const parsed = parseActions<RecordConfig>(
			this.#registry,
			[
				{ id: 'debounced', $type: 'record', triggers: [{ trigger: 'change', debounce: this.#debounceMs }] },
				{ id: 'plain', $type: 'record', triggers: ['change'] },
			],
			{ triggers: { change: changeOptions } },
		);
		if (!parsed.success) throw new Error(parsed.issues.map((issue) => issue.message).join(', '));
		this.#actions = parsed.data;
		this.#dispatcher = new ActionDispatcher(this.#registry, {
			mergeContext: (replaced, next) => {
				this.#mark('debounced', replaced, 'replaced', ['waiting']);
				return next;
			},
		});
	}

	snapshot(): LanesSnapshot {
		return {
			name: NAME,
			description: DESCRIPTION,
			code: [
				`{ id: 'debounced', $type: 'record', triggers: [{ trigger: 'change', debounce: ${this.#debounceMs} }] }`,
				`{ id: 'plain', $type: 'record', triggers: ['change'] }`,
				`void dispatcher.dispatch({ actions, trigger: 'change', context });`,
			].join('\n'),
			lanes: LANE_IDS.map((id) => ({
				id,
				...LANE_COPY[id],
				item: id === 'debounced' ? `{ trigger: 'change', debounce: ${this.#debounceMs} }` : `'change'`,
				runs: this.#runs[id].map((run) => ({ ...run })),
			})),
			events: this.#events.map((event) => ({ ...event })),
			fires: this.#fires,
			phase: this.#fires === 0 ? 'idle' : 'active',
		};
	}

	subscribe(listener: Listener): () => void {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	}

	/** Dispatches `change` once, as a change of the form would. */
	fire(): void {
		this.#fires += 1;
		const context: LaneContext = { runId: this.#fires, generation: this.#generation };
		for (const id of LANE_IDS) this.#runs[id].push({ n: context.runId, state: 'waiting' });
		this.#emit();
		void this.#dispatcher.dispatch({
			actions: this.#actions,
			trigger: 'change',
			context,
			signal: this.#controller.signal,
		});
	}

	/** Drops every run: what waits is dropped, what runs is aborted, and the lanes start empty. */
	reset(): void {
		this.#generation += 1;
		this.#controller.abort();
		this.#controller = new AbortController();
		this.#dispatcher.cancel();
		this.#runs = emptyRuns();
		this.#events = [];
		this.#fires = 0;
		this.#emit();
	}

	dispose(): void {
		this.#generation += 1;
		this.#controller.abort();
		this.#dispatcher.cancel();
		this.#listeners.clear();
	}

	#emit(): void {
		const next = this.snapshot();
		for (const listener of this.#listeners) listener(next);
	}

	/**
	 * Moves a run to `state` when it still exists in this generation and is in one of `from`.
	 *
	 * @remarks A reset aborts the runs in flight, which then report into lanes that no longer hold them.
	 */
	#mark(lane: LaneId, { runId, generation }: LaneContext, state: LaneRunState, from?: readonly LaneRunState[]): void {
		if (generation !== this.#generation) return;
		const run = this.#runs[lane].find((candidate) => candidate.n === runId);
		if (!run || (from && !from.includes(run.state))) return;
		run.state = state;
		this.#events = [...this.#events.slice(-7), { lane, n: runId, state }];
		this.#emit();
	}

	async #execute({ config, signal, runId, generation }: RecordContext) {
		const lane = config.id as LaneId;
		const run = { runId, generation };
		this.#mark(lane, run, 'running');
		try {
			await this.#sleep(this.#slowMs, signal);
		} catch (error) {
			if (!isAbort(error)) throw error;
			this.#mark(lane, run, 'aborted');
			throw error;
		}
		this.#mark(lane, run, 'done');
		return { success: true };
	}
}
