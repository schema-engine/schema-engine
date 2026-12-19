import { safeParseNode } from '@schema-engine/registry';
import { codedIssue, type FormValidationIssue } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import type { ParsedDerivations } from './parse-derivations.js';
import { fromSchemaIssues } from './schema-issues.js';
import type { SourceFields } from './source-fields.js';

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

/**
 * The refusal of a field whose `defaultValue` is a reference (`{ $from }`) when the engine has no derivation registered:
 * `forms/unknown-derivation` at the `$from`, as for a registered engine whose form lacks the derivation.
 *
 * @remarks
 * Without derivations nothing reads a reference, so it would be taken for a literal object default that no field's value
 * accepts, and dropped without a word. It stands in for the bound-prop checks, which only a registered derivation brings
 * along, and it matches any object with a string `$from` so a misspelled reference is refused too. Every other bound key
 * is refused by the element's own schema.
 */
export function unregisteredBoundDefaults(
	source: Pick<SourceFields, 'documentPaths'>,
	options: Pick<ValidateFormOptions, 'derivations'>,
): FormValidationIssue[] {
	const hint = options.derivations?.hint ?? DERIVATION_HINT;
	return [...source.documentPaths].flatMap(([element, path]) => {
		const bound = (element as { defaultValue?: unknown }).defaultValue;
		if (typeof bound !== 'object' || bound === null || Array.isArray(bound)) return [];
		const id = (bound as { $from?: unknown }).$from;
		if (typeof id !== 'string') return [];
		return [
			codedIssue(
				[...path, 'defaultValue', '$from'],
				`A bound prop reads the result of '${id}', which is no derivation of the form. ${hint}`,
				'forms/unknown-derivation',
				{ id },
			),
		];
	});
}
