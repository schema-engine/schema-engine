import * as z from 'zod/mini';
import {
	repeatedIdentityIssues,
	safeParseNode,
	safeParseStandardSchema,
	standardSchema,
	type Identity,
	type NodeLookup,
	type StandardSchemaIssue,
} from '@schema-engine/registry';
import { FormDebounceSchema } from '../../actions/triggers.js';
import {
	DerivationInputsSchema,
	configOf,
	ownKeysOf,
	parsedConfig,
	type FormDerivationInput,
} from '../../derivations/reference.js';
import type { AnyDerivationRegistration } from '../../derivations/types.js';
import type { FormValidationIssue } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import { fromSchemaIssues } from './schema-issues.js';
import { DERIVATION_HINT } from './unregistered-derivations.js';

/** A derivation entry that passed, with the registration its `$type` names and where it sits in `derivations`. */
export interface ParsedDerivationEntry {
	readonly index: number;
	readonly item: FormDerivationInput;
	readonly registration: AnyDerivationRegistration;
}

/** What {@link parseDerivations} found. */
export interface ParsedDerivations {
	readonly issues: FormValidationIssue[];
	/** The entries that passed, in document order. A malformed entry is left out, and its issues are in `issues`. */
	readonly entries: readonly ParsedDerivationEntry[];
	/** What each entry's schema parsed its own keys into, by id: the config `derive` receives. */
	readonly configs: ReadonlyMap<string, unknown>;
	/** The ids the document gives its derivations, malformed entries included, so a `$from` is not refused for naming one. */
	readonly ids: ReadonlySet<string>;
}

const at = (key: string) => (issue: StandardSchemaIssue) => ({
	...issue,
	path: [key, ...(issue.path ?? [])],
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The schema of a whole entry: the keys the engine owns (`id`, `inputs`, `debounce`), then the remaining keys checked by
 * the registration's schema, merged into the parsed entry.
 *
 * @remarks `safeParseNode` runs it once it has found the registration, so the entry is an object with a registered `$type`.
 */
function entrySchema(registration: AnyDerivationRegistration) {
	return standardSchema<Record<string, unknown>>((value) => {
		const entry = value as Record<string, unknown>;
		const issues: StandardSchemaIssue[] = [];
		if (typeof entry.id !== 'string' || entry.id === '') {
			issues.push({ message: 'Derivation id must be a non-empty string.', path: ['id'] });
		}
		let inputs: Record<string, unknown> = {};
		if (entry.inputs === undefined) {
			issues.push({
				message: 'inputs is required: it maps each input of the derivation to its source.',
				path: ['inputs'],
			});
		} else {
			const parsed = z.safeParse(DerivationInputsSchema, entry.inputs);
			if (parsed.success) inputs = parsed.data;
			else issues.push(...parsed.error.issues.map(at('inputs')));
		}
		let debounce: unknown;
		if (entry.debounce !== undefined) {
			const parsed = z.safeParse(FormDebounceSchema, entry.debounce);
			if (parsed.success) debounce = parsed.data;
			else issues.push(...parsed.error.issues.map(at('debounce')));
		}
		const own = safeParseStandardSchema(registration.schema, ownKeysOf(entry));
		if (!own.success) return { issues: [...issues, ...own.error.issues] };
		if (!isRecord(own.data)) {
			return { issues: [...issues, { message: 'The schema of a derivation must return an object.', path: [] }] };
		}
		if (issues.length > 0) return { issues };
		const normalized = {
			...own.data,
			id: entry.id,
			$type: entry.$type,
			inputs,
			...(debounce === undefined ? {} : { debounce }),
		};
		Object.defineProperty(normalized, parsedConfig, { value: own.data });
		return { value: normalized };
	});
}

/**
 * Parses the `derivations` of the form, each entry as a node of the derivation registry.
 *
 * @remarks
 * The entries arrive as authored (`z.unknown()` in the envelope), so an entry that is not an object, has no `$type` or
 * names an unregistered one is that entry's issue, and the other entries are still checked. Each entry is checked by
 * `safeParseNode`: `id` (a non-empty string), `inputs` (each input to a field path or a `{ $from, path? }` reference)
 * and `debounce` by the engine, the remaining keys by the registration's schema. A repeated `id` is
 * `registry/duplicate-identity` at the `id` of the later entry. Whether the sources, the references and the input names
 * make sense is checked by `derivationIssues`, once the elements are known.
 */
export function parseDerivations(items: unknown, options: Pick<ValidateFormOptions, 'derivations'>): ParsedDerivations {
	if (items === undefined) return { issues: [], entries: [], configs: new Map(), ids: new Set() };
	const registry = options.derivations;
	const lookup: NodeLookup<Pick<AnyDerivationRegistration, 'schema'>> = {
		get(type) {
			const registration = registry?.get(type);
			return registration && { schema: entrySchema(registration) };
		},
		hint: registry?.hint ?? DERIVATION_HINT,
	};
	const list = Array.isArray(items) ? items : [];
	const issues: FormValidationIssue[] = [];
	const entries: ParsedDerivationEntry[] = [];
	const identities: Identity[] = [];
	list.forEach((entry: unknown, index) => {
		if (isRecord(entry) && typeof entry.id === 'string' && entry.id !== '') {
			identities.push({ key: entry.id, path: ['derivations', index, 'id'] });
		}
		const parsed = safeParseNode(lookup, entry, { path: ['derivations', index] });
		if (!parsed.success) {
			issues.push(...fromSchemaIssues(parsed.issues, []));
			return;
		}
		const registration = registry?.get(parsed.$type);
		if (registration) entries.push({ index, item: parsed.data as FormDerivationInput, registration });
	});
	const repeated = repeatedIdentityIssues(identities, { label: 'Derivation id' });
	if (repeated.length > 0) issues.push(...fromSchemaIssues(repeated, []));
	return {
		issues,
		entries,
		configs: new Map(entries.map(({ item }) => [item.id, configOf(item)])),
		ids: new Set(identities.map(({ key }) => key)),
	};
}
