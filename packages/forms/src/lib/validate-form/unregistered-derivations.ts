import { safeParseNode } from '@schema-engine/registry';
import type { FormValidationIssue } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import type { ParsedDerivations } from './parse-derivations.js';
import { fromSchemaIssues } from './schema-issues.js';

/** The sentence that follows the refusal of a `$type` no derivation is registered for. */
export const DERIVATION_HINT = 'Register it with createFormEngine({ derivations: [...] }).';

/**
 * What parsing the `derivations` of a form gives when the engine has none registered: every entry is refused.
 *
 * @remarks It stands in for `parseDerivations`, which only a registered derivation brings along, so an engine without
 * derivations carries none of the code that checks them.
 */
export function unregisteredDerivations(
	items: unknown,
	options: Pick<ValidateFormOptions, 'derivations'>,
): ParsedDerivations {
	const lookup = { get: () => undefined, hint: options.derivations?.hint ?? DERIVATION_HINT };
	const issues: FormValidationIssue[] = Array.isArray(items)
		? items.flatMap((entry: unknown, index) => {
				const parsed = safeParseNode(lookup, entry, { path: ['derivations', index] });
				return parsed.success ? [] : fromSchemaIssues(parsed.issues, []);
			})
		: [];
	return { issues, entries: [], configs: new Map(), ids: new Set() };
}
