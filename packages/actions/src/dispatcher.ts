import type {
	ActionConfigBase,
	ActionDispatchInput,
	ActionDispatchResult,
	ActionExecutionResult,
	ActionSequenceEntry,
	AnyActionRegistration,
	ParsedAction,
	ParsedActionSequence,
	TriggerItem,
} from './types.js';
import type { NodeLookup } from '@schema-engine/registry';
import { loggableError, logger } from './logger.js';

type MetadataContext = { metadata?: Record<string, unknown> };

function isMetadataContext(value: unknown): value is MetadataContext {
	return typeof value === 'object' && value !== null;
}

function isGroup<T extends ActionConfigBase>(entry: ActionSequenceEntry<T>): entry is readonly T[] {
	return Array.isArray(entry);
}

function isCancellation(error: unknown, signal: AbortSignal): boolean {
	return signal.aborted && error instanceof Error && error.name === 'AbortError';
}

function asItem(input: unknown): TriggerItem {
	return typeof input === 'object' && input !== null && 'trigger' in input
		? { ...input, trigger: String(input.trigger) }
		: { trigger: String(input) };
}

type ActionMatch<TBaseContext, TTrigger> =
	{ runs: false } | { runs: true; registration: AnyActionRegistration<TBaseContext, TTrigger> | undefined };

/**
 * Dispatches actions in sequence, allowing groups to execute concurrently.
 *
 * @remarks
 * The registry is any {@link NodeLookup}: a `createRegistry` or `createMutableRegistry` result from
 * `@schema-engine/registry`, or `{ get }` over a store of your own. The context and trigger types are inferred from the
 * registrations, which fix them through `defineAction<Context, Trigger>()`. The dispatcher calls only `get`, at
 * dispatch time, so a mutable registry may gain registrations after the dispatcher is built.
 */
export class ActionDispatcher<TBaseContext = unknown, TTrigger = string> {
	constructor(private readonly registry: NodeLookup<AnyActionRegistration<TBaseContext, TTrigger>>) {}

	async dispatch<TConfig extends ActionConfigBase>({
		actions,
		trigger,
		context,
		metadata,
		triggeredBy,
		signal: outer,
	}: ActionDispatchInput<TConfig, TBaseContext, TTrigger>): Promise<ActionDispatchResult[]> {
		if (!actions?.length) return [];
		const enhancedContext = metadata ? this.mergeMetadata(context, metadata) : context;
		const results: ActionDispatchResult[] = [];
		for (const [sequenceIndex, entry] of actions.entries()) {
			if (outer?.aborted) break;
			const controller = new AbortController();
			const abortWithOuter = () => controller.abort(outer?.reason);
			outer?.addEventListener('abort', abortWithOuter, { once: true });
			const run = async (
				action: ParsedAction<TConfig>,
				groupIndex?: number,
			): Promise<ActionDispatchResult | undefined> => {
				const match = this.match(action, trigger);
				if (!match.runs) return undefined;
				const { registration } = match;
				if (!registration) {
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
				let result: ActionExecutionResult;
				let cancelled = false;
				let threwNonError = false;
				try {
					result = await registration.execute({
						...enhancedContext,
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
				if (!result.success) {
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
					status: cancelled ? 'cancelled' : result.success ? 'succeeded' : 'failed',
					cancellationRequested,
				};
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
	 * Whether `dispatch` would run, or report a missing handler for, at least one of the actions on this trigger.
	 *
	 * @remarks
	 * Lets a caller skip building a context for a trigger no action answers. It checks the same conditions
	 * `dispatch` does, so the two cannot disagree.
	 */
	hasMatching<TConfig extends ActionConfigBase>(actions: ParsedActionSequence<TConfig>, trigger: TTrigger): boolean {
		return actions.some((entry) =>
			isGroup(entry) ? entry.some((action) => this.match(action, trigger).runs) : this.match(entry, trigger).runs,
		);
	}

	/**
	 * @remarks
	 * An action answers a trigger by the `trigger` name of one of its items. An action of an unregistered type always
	 * matches, so `dispatch` can report the missing handler. The registration it looked up comes back so `dispatch` does
	 * not look it up again.
	 */
	private match(action: ActionConfigBase, trigger: TTrigger): ActionMatch<TBaseContext, TTrigger> {
		if (action.enabled === false) return { runs: false };
		const registration = this.registry.get(action.$type);
		const defaults = registration ? (registration.metadata.defaultTriggers ?? []).map(asItem) : undefined;
		const candidates = action.triggers ?? defaults;
		if (candidates !== undefined && !candidates.some((candidate) => candidate.trigger === trigger)) {
			return { runs: false };
		}
		return { runs: true, registration };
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
