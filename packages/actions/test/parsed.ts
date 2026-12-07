import * as z from 'zod/mini';
import { parseActions } from '../src/parse-actions';
import type { ActionConfigBase, ParsedActionSequence } from '../src/types';

type Registry = Parameters<typeof parseActions>[0];

const acceptAnything = { schema: z.unknown() };

/**
 * Parses actions against the registry a dispatcher under test uses, accepting any shape, for the tests that exercise
 * dispatch and not the checking: the entries get the triggers of their registration, as in production.
 *
 * @remarks
 * A `$type` the registry does not hold is accepted too, with no triggers, so a test can dispatch an entry whose
 * handler is missing.
 */
export function parsed<TConfig extends ActionConfigBase = ActionConfigBase>(
	registry: Registry,
	actions: readonly unknown[],
): ParsedActionSequence<TConfig> {
	const lookup = { get: (type: string) => registry.get(type) ?? acceptAnything };
	const result = parseActions<TConfig>(lookup, actions);
	if (!result.success) throw new Error(result.issues.map((issue) => issue.message).join(', '));
	return result.data;
}
