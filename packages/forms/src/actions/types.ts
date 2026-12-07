import type {
	ActionConfigBase,
	ActionConfigInput,
	ActionExecutionResult as GenericActionExecutionResult,
} from '@schema-engine/actions';
import type { ActionArguments } from '../types/registration.js';

/**
 * Action configs as an engine's registered action map parses them: every item of `triggers` is an object.
 *
 * @remarks What an author writes, with trigger names, is {@link FormActionInput}.
 */
export type FormActionConfig<TActions extends Record<string, unknown> = Record<string, unknown>> =
	string extends keyof TActions
		? ActionConfigBase<string> & { [key: string]: unknown }
		: [keyof TActions] extends [never]
			? never
			: {
					[K in keyof TActions & string]: { readonly $type: K } & ActionArguments<TActions[K]> &
						ActionConfigBase<K> & {
							[key: string]: unknown;
						};
				}[keyof TActions & string];

/** The action configs an author writes for an engine's registered action map: a trigger is a name or an item. */
export type FormActionInput<TActions extends Record<string, unknown> = Record<string, unknown>> =
	string extends keyof TActions
		? ActionConfigInput<string> & { [key: string]: unknown }
		: [keyof TActions] extends [never]
			? never
			: {
					[K in keyof TActions & string]: { readonly $type: K } & ActionArguments<TActions[K]> &
						ActionConfigInput<K> & {
							[key: string]: unknown;
						};
				}[keyof TActions & string];

/** Form actions may request browser navigation after completion. */
export interface ActionExecutionResult<TData = unknown> extends GenericActionExecutionResult<TData> {
	redirectUrl?: string;
}
