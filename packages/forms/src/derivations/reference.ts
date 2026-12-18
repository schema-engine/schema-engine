import * as z from 'zod/mini';
import type { Debounce } from '@schema-engine/actions';

/**
 * A reference to the result of a derivation, written where a document needs one: `{ "$from": "years-left" }`, with
 * `path` picking a member of an object result (`"peak.capital"`, `"series.0"`).
 */
export interface DerivedReference {
	readonly $from: string;
	readonly path?: string;
}

/** What names an input: a field, written as a constraint writes its `field`, or the result of another derivation. */
export type DerivationSource = string | DerivedReference;

/**
 * The shape of a {@link DerivedReference}, which an input of a derivation and a bound prop of an element write.
 *
 * @remarks Strict, so a misspelled key is an issue at that key.
 */
export const DerivedReferenceSchema = z.strictObject({
	$from: z.string().check(z.minLength(1)),
	path: z.optional(z.string().check(z.minLength(1))),
});

/**
 * The shape of the `inputs` of a derivation entry: each name the derivation's `input` declares, to its source.
 *
 * @remarks Strict, so a misspelled `$from` key is an issue at that key, and a reference is never mistaken for a field path.
 */
export const DerivationInputsSchema = z.record(
	z.string().check(z.minLength(1)),
	z.union([z.string().check(z.minLength(1)), DerivedReferenceSchema]),
);

/**
 * A derivation entry of a form document: the keys the engine owns, then the keys of the derivation's own schema.
 *
 * @remarks `debounce` is the wait for quiet of the engine's `Debounce`, as for actions: each change of the inputs restarts it, and `maxWait` caps it. It delays only an asynchronous derivation; a synchronous one answers at once.
 */
export interface FormDerivationInput {
	readonly $type: string;
	readonly id: string;
	readonly inputs: Readonly<Record<string, DerivationSource>>;
	readonly debounce?: Debounce;
	readonly [key: string]: unknown;
}

/**
 * The keys of an entry that are the derivation's own, which its registration's `schema` parsed: everything but `id`,
 * `$type`, `inputs` and `debounce`.
 */
export function ownKeysOf(entry: Readonly<Record<string, unknown>>): Record<string, unknown> {
	return Object.fromEntries(Object.entries(entry).filter(([key]) => !ENGINE_KEYS.includes(key)));
}

/**
 * The channel by which the schema of an entry hands the value it parsed the entry's own keys into to `parseDerivations`.
 *
 * @remarks
 * Not enumerable, so it is no key of the entry, and a copy of the entry does not carry it. `validateForm` moves the value
 * into the provenance of the normalized form (`getDerivationConfigs`), since the parsed value may be more than a record (a
 * `transform` can make it a class instance) and a form is copied as plain data.
 */
export const parsedConfig: unique symbol = Symbol.for('@schema-engine/forms.derivation-config');

/** The config `derive` receives for an entry that has been parsed: what its `schema` parsed, else its own keys as they are. */
export function configOf(entry: Readonly<Record<string, unknown>>): unknown {
	return parsedConfig in entry ? (entry as { readonly [parsedConfig]: unknown })[parsedConfig] : ownKeysOf(entry);
}

/** The keys of a derivation entry that the engine owns and a registration's `schema` never sees. */
export const ENGINE_KEYS: readonly string[] = ['id', '$type', 'inputs', 'debounce'];

/** Whether `value` is a well-formed {@link DerivedReference}, which no field path can be. */
export function isDerivedReference(value: unknown): value is DerivedReference {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
	const keys = Object.keys(value);
	const { $from, path } = value as { $from?: unknown; path?: unknown };
	return (
		typeof $from === 'string' &&
		$from !== '' &&
		keys.every((key) => key === '$from' || key === 'path') &&
		(path === undefined || (typeof path === 'string' && path !== ''))
	);
}

/**
 * The member of `value` at the dotted `path`, or `{ found: false }` when `value` has none.
 *
 * @remarks
 * Reads own members of objects and indexes of arrays only, so a path never reaches a prototype or the `length` of an
 * array. It is checked at every result, an undefined one included.
 */
export function readReferencePath(value: unknown, path: string): { found: true; value: unknown } | { found: false } {
	let current = value;
	for (const segment of path.split('.')) {
		if (typeof current !== 'object' || current === null || !Object.hasOwn(current, segment))
			return { found: false };
		if (Array.isArray(current) && !/^(?:0|[1-9]\d*)$/.test(segment)) return { found: false };
		current = (current as Record<string, unknown>)[segment];
	}
	return { found: true, value: current };
}
