declare const requiredInAuthoring: unique symbol;

/**
 * A schema of a key that its default lets a document leave out, and that the authoring types of an engine require all the
 * same.
 *
 * @remarks
 * The mark is on the schema type, so it holds for any registration of that schema, including one typed by hand that says
 * nothing of its `bindable` keys. It is a type only: no value carries it.
 */
export type RequiredInAuthoring<TSchema> = TSchema & { readonly [requiredInAuthoring]?: true };

/** The keys of an object schema marked {@link RequiredInAuthoring}. */
export type AuthoringRequiredKeys<TSchema> = TSchema extends {
	readonly _zod: { readonly def: { shape: infer TShape } };
}
	? {
			[K in keyof TShape]-?: 0 extends 1 & TShape[K]
				? never
				: typeof requiredInAuthoring extends keyof TShape[K]
					? K
					: never;
		}[keyof TShape]
	: never;
