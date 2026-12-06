import type { BaseRegistration, RegistrationMetadata } from '@schema-engine/registry';

/**
 * How long a trigger item waits for quiet before its run starts, in milliseconds: a number, or `{ wait, maxWait }`.
 *
 * @remarks
 * Each new dispatch of the same item in a lane restarts the wait, and only the newest pending run of that lane
 * survives. `maxWait` caps the time from the first pending run, so a steady stream of changes still runs every
 * `maxWait`: it covers what a throttle would. A domain lets a trigger take `debounce` by including it in that trigger's options schema; see
 * {@link debounceSchema}.
 */
export type Debounce = number | { readonly wait: number; readonly maxWait?: number };

/**
 * One entry of `triggers`, parsed: the name of the trigger plus the options that say when the entry runs.
 *
 * @template TTrigger - The trigger name type
 *
 * @remarks
 * {@link parseActions} turns every item of an entry into this object form, so code reads one shape. The options are the
 * domain's: each trigger names the schema of its options in {@link ParseActionsOptions.triggers}. Only `debounce`
 * belongs to the engine, because the dispatcher acts on it.
 */
export interface TriggerItem<TTrigger = string> {
	readonly trigger: TTrigger;
	readonly debounce?: Debounce;
	readonly [option: string]: unknown;
}

/** A trigger item as an author writes it: the name alone, or the object with its options. */
export type TriggerInput<TTrigger = string> = TTrigger | TriggerItem<TTrigger>;

/**
 * The keys every action entry carries, owned by the engine, as {@link parseActions} returns them.
 *
 * @template TType - The action type identifier
 *
 * @remarks
 * {@link parseActions} checks these keys itself and hands only the rest to the registration's schema. A
 * registration's config type is this interface plus the output of its schema, which lists the action's own
 * arguments and none of these keys: `ActionConfigBase<'post'> & { endpoint: string }`. `triggers` holds items; what an
 * author writes is {@link ActionConfigInput}.
 */
export interface ActionConfigBase<TType extends string = string> {
	/** Unique identifier for this action instance */
	id: string;
	/** Action type - references a registered action */
	$type: TType;
	/** Whether this action is enabled */
	enabled?: boolean;
	/** The triggers this entry answers, replacing the registration's `defaultTriggers`; a parsed entry always has them */
	triggers?: readonly TriggerItem[];
}

/**
 * The keys every action entry carries, as an author writes them: a trigger is a name or an item.
 *
 * @template TType - The action type identifier
 */
export interface ActionConfigInput<TType extends string = string> extends Omit<ActionConfigBase<TType>, 'triggers'> {
	/** The triggers this entry answers, replacing the registration's `defaultTriggers` */
	triggers?: readonly TriggerInput[];
}

/**
 * Action Runtime Context
 *
 * Context received by action handlers at execution time.
 * The dispatcher creates this runtime shape by enriching the caller-provided
 * base context with the current action config and trigger.
 *
 * @template TConfig - Action configuration type
 * @template TBaseContext - Caller-provided base context
 * @template TTrigger - Trigger/event type
 */
export type ActionRuntimeContext<TConfig = unknown, TBaseContext = unknown, TTrigger = string> = TBaseContext & {
	/** Current action configuration */
	config: TConfig;
	/** Trigger/event that caused this action to execute */
	trigger: TTrigger;
	/** Action config that triggered nested execution, when applicable */
	triggeredBy?: TConfig;
	/** Cooperative cancellation for the current action. */
	signal: AbortSignal;
};

/**
 * Action Execution Result
 *
 * Standardized return type for all action handlers.
 * Provides success status, messages, data, and flow control information.
 *
 * @template TData - Type of data returned by the action
 *
 * @example Success Result
 * ```typescript
 * return {
 *   success: true,
 *   message: "Action completed successfully",
 *   data: { submissionId: "abc123" },
 *   shouldContinue: true
 * };
 * ```
 *
 * @example Error Result
 * ```typescript
 * return {
 *   success: false,
 *   error: "Validation failed",
 *   shouldContinue: false,
 * };
 * ```
 */
export interface ActionExecutionResult<TData = unknown> {
	/** Whether the action executed successfully */
	success: boolean;
	/** Success message to display or log */
	message?: string;
	/** Error message if action failed */
	error?: string;
	/** Original error thrown by the handler, when available. */
	cause?: unknown;
	/** Data returned by the action (e.g., API response) */
	data?: TData;
	/**
	 * Whether to continue after this action fails.
	 *
	 * @remarks
	 * The dispatcher stops after a failed action only when this is `false`. Form submissions also
	 * fail only for unsuccessful actions with `shouldContinue: false`; omitted or `true` continues.
	 */
	shouldContinue?: boolean;
}

/**
 * An action result annotated by the dispatcher for correlation with its configuration.
 *
 * @remarks
 * `status` tells whether the action ran to its end: `succeeded` and `failed` are what the handler returned, and a handler
 * that returned has run whatever `cancellationRequested` says. `cancelled` is a handler that threw an `AbortError` after
 * its signal aborted. `skipped` is an action the dispatch's `signal` aborted before it started: the handler never ran, and
 * the result is a stand-in with `success: false` and `shouldContinue: true`. A caller that must run again what an abort cut
 * off runs again the `cancelled` and `skipped` results, and nothing else. An action that does not match the trigger, a
 * disabled one, one that a `shouldContinue: false` stopped, and a debounced run have no result, and a dispatch whose
 * signal is aborted when it is called matches nothing, asks no `accept` and resolves to `[]`.
 */
export type ActionDispatchResult<TData = unknown> = ActionExecutionResult<TData> & {
	actionId: string;
	sequenceIndex: number;
	groupIndex?: number;
	status: 'succeeded' | 'failed' | 'cancelled' | 'skipped';
	cancellationRequested: boolean;
};

/** A sequence entry is either one action or a group that runs concurrently. */
export type ActionSequenceEntry<TConfig extends ActionConfigBase> = TConfig | readonly TConfig[];

declare const PARSED_ACTION: unique symbol;

/**
 * An action config that {@link parseActions} checked against its registration's schema.
 *
 * @remarks
 * The brand exists in the type only. {@link parseActions} is the one function that produces it, and
 * {@link ActionDispatcher.dispatch} accepts nothing else, so an action that arrived as raw JSON or an object
 * literal cannot reach a handler unchecked.
 *
 * It always carries its `triggers`: the entry's own, or the registration's `defaultTriggers` when it had none, each
 * an object. The dispatcher matches nothing else.
 */
export type ParsedAction<TConfig extends ActionConfigBase = ActionConfigBase> = TConfig & {
	readonly [PARSED_ACTION]: true;
	readonly triggers: readonly TriggerItem[];
};

/** The sequence {@link parseActions} returns and {@link ActionDispatcher.dispatch} runs. */
export type ParsedActionSequence<TConfig extends ActionConfigBase = ActionConfigBase> = readonly ActionSequenceEntry<
	ParsedAction<TConfig>
>[];

/**
 * Action Handler Function Type
 *
 * Function signature for action handlers using the current runtime-enrichment model.
 * At execution time, the domain context is enriched with the current action config
 * and trigger before the handler is called.
 *
 * @template TConfig - The action configuration type
 * @template TContext - Domain-specific base context data
 * @template TTrigger - The trigger/event type
 * @template TData - The type of data returned by the action
 */
export type ActionHandler<TConfig = unknown, TContext = unknown, TTrigger = string, TData = unknown> = (
	context: ActionRuntimeContext<TConfig, TContext, TTrigger>,
) => Promise<ActionExecutionResult<TData>> | ActionExecutionResult<TData>;

/**
 * Action Metadata
 *
 * Descriptive information about an action type.
 *
 * @template TTrigger - The trigger/event type
 */
export interface ActionMetadata<TTrigger = string> extends RegistrationMetadata {
	/** Icon identifier (optional) */
	icon?: string;
	/**
	 * The triggers this action answers when an entry has no `triggers`, as names or items with options.
	 *
	 * @remarks {@link parseActions} checks them against the same trigger schemas as an entry's own `triggers` and puts the
	 * normalized items on each parsed entry that has no `triggers`, so the dispatcher reads only the entry.
	 */
	defaultTriggers?: readonly TriggerInput<TTrigger>[];
	/** Category for grouping actions (optional) */
	category?: string;
}

/**
 * Action Registration
 *
 * Configuration object for registering actions in an action registry.
 * Used to define action behavior, validation, and metadata. The schema describes the action's own
 * arguments; {@link ActionConfigBase} keys are checked by {@link parseActions}.
 *
 * @template TConfig - Action configuration type
 * @template TBaseContext - Caller-provided base context data
 * @template TTrigger - The trigger/event type
 *
 * @example
 * ```typescript
 * import * as z from 'zod/mini';
 *
 * const logAction: ActionRegistration<LogActionConfig, AppContext, AppTrigger> = {
 *   $type: 'log',
 *   schema: z.object({
 *     level: z.enum(['info', 'warn', 'error']),
 *     message: z.string(),
 *   }),
 *   metadata: {
 *     name: 'Log Message',
 *     description: 'Logs a message to the console',
 *     defaultTriggers: ['change', 'submit'],
 *   },
 *   execute: async (context) => {
 *     console[context.config.level](context.config.message);
 *     return { success: true };
 *   },
 * };
 * ```
 */
export interface ActionRegistration<
	TConfig extends ActionConfigBase = ActionConfigBase,
	TBaseContext = unknown,
	TTrigger = string,
	TData = unknown,
> extends BaseRegistration<TConfig, ActionMetadata<TTrigger>> {
	/** Unique action type identifier */
	$type: TConfig['$type'];
	/**
	 * Action execution function.
	 * Receives the runtime context produced by the dispatcher.
	 */
	execute: ActionHandler<TConfig, TBaseContext, TTrigger, TData>;
}

/**
 * An action registration of any config shape, for a registry that holds actions of several configs.
 *
 * @remarks
 * A registry holds actions of many config shapes, so the config type is an existential placeholder: `any` is the one
 * type every `ActionRegistration<TConfig, ...>` is assignable to, whatever its `TConfig`. Use it as the type of a
 * `createMutableRegistry<AnyActionRegistration<Context, Trigger>>('Action')`, which a single `ActionRegistration<TConfig>`
 * could not type. The `$type` stays a `string`: with `any` as the config, `TConfig['$type']` would be `any`.
 */
export type AnyActionRegistration<TBaseContext = unknown, TTrigger = string> = Omit<
	ActionRegistration<any, TBaseContext, TTrigger>,
	'$type'
> & { readonly $type: string };

/** Input for trigger-based sequential dispatch. */
export interface ActionDispatchInput<
	TConfig extends ActionConfigBase = ActionConfigBase,
	TBaseContext = unknown,
	TTrigger = string,
> {
	trigger: TTrigger;
	actions: ParsedActionSequence<TConfig>;
	context: TBaseContext;
	triggeredBy?: TConfig;
	metadata?: Record<string, unknown>;
	/**
	 * Names the lane of the runs this dispatch starts, inside each entry's own: runs with the same key wait for each other, and runs with different keys do not.
	 *
	 * @remarks A domain passes what the run is about, such as a field's path, so two fields never wait on each other.
	 */
	lane?: string;
	/**
	 * Decides per trigger item whether it answers this dispatch, before any wait starts: `true` runs it, `false` ignores it, and `'supersede'` ends its pending or queued debounced run in the lane and starts nothing.
	 *
	 * @remarks
	 * For the options a domain owns (which field changed, say). An item it refuses neither runs nor restarts a debounce, and
	 * the dispatcher does not know what the options mean. `'supersede'` is for a value that replaced the one the item's run was
	 * armed for, though it is no run itself (a field commit whose validity is not known yet, or that fails the item's `validity`): the earlier value is
	 * not run after the one that replaced it. It takes effect when the dispatch is called, before anything is awaited. It sees the item that matched the trigger, an entry's own or a default. It runs once per item per dispatch, before
	 * anything runs, so a predicate that is not pure (a permit it spends) sees each item once, and never sees one of a dispatch whose `signal` is already aborted.
	 */
	accept?: (item: TriggerItem) => boolean | 'supersede';
	/**
	 * Cancels the dispatch from outside.
	 *
	 * @remarks It is chained into the signal each action receives, and the sequence runs no further entry once it is aborted.
	 */
	signal?: AbortSignal;
}

/**
 * Create a strongly typed action-definition helper for one domain.
 */
export function defineAction<TBaseContext, TTrigger = string>() {
	return function <TConfig extends ActionConfigBase, TData = unknown>(
		registration: ActionRegistration<TConfig, TBaseContext, TTrigger, TData>,
	): ActionRegistration<TConfig, TBaseContext, TTrigger, TData> {
		return registration;
	};
}
