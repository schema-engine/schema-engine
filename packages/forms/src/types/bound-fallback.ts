declare const boundFallback: unique symbol;

/**
 * A schema of a key that a document must write, as a literal or as a reference to a derivation, and that reads a
 * fallback value until the derivation has a result.
 *
 * @remarks
 * The mark is on the schema type, so it holds for any registration of that schema, including one typed by hand that says
 * nothing of its `bindable` keys. It is a type only: no value carries it. See {@link withBoundFallback}.
 */
export type BoundFallback<TSchema> = TSchema & { readonly [boundFallback]?: true };

/** The keys of an object schema marked {@link BoundFallback}. */
export type BoundFallbackKeys<TSchema> = TSchema extends {
	readonly _zod: { readonly def: { shape: infer TShape } };
}
	? {
			[K in keyof TShape]-?: 0 extends 1 & TShape[K]
				? never
				: typeof boundFallback extends keyof TShape[K]
					? K
					: never;
		}[keyof TShape]
	: never;

const fallbacks = new WeakMap<object, { readonly value: unknown }>();

/**
 * Marks the schema of a required key as one a derivation may bind, reading `fallback` until the derivation has a result.
 *
 * @param schema - The schema of the key, which stays required in a document and in the JSON Schema
 * @param fallback - What the key reads while it is bound and its derivation has no value: it must pass `schema`
 *
 * @remarks
 * A required key is otherwise not bindable, since a bound prop is what the key's schema makes of an absent value. The
 * fallback stands in for that value, so a choice element still renders an empty list while its options are on their way,
 * and a document that writes neither a list nor a reference is refused. The mark belongs to `schema` itself: a schema
 * built from it, such as `z.optional(schema)`, does not carry it.
 */
export function withBoundFallback<TSchema extends object>(schema: TSchema, fallback: unknown): BoundFallback<TSchema> {
	fallbacks.set(schema, { value: fallback });
	return schema;
}

/** The fallback a schema was marked with by {@link withBoundFallback}, if any. */
export function boundFallbackOf(schema: unknown): { readonly value: unknown } | undefined {
	return typeof schema === 'object' && schema !== null ? fallbacks.get(schema) : undefined;
}
