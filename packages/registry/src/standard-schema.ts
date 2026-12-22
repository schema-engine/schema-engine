import type { StandardSchemaV1 } from '@standard-schema/spec';

export type StandardSchemaIssue = StandardSchemaV1.Issue;

export type StandardSchemaSafeParseResult<T> =
	{ success: true; data: T } | { success: false; error: { issues: StandardSchemaIssue[] } };

/**
 * Whether `schema` is a Standard Schema: an object or function with a `~standard.validate` function.
 *
 * @remarks
 * It looks at the shape only and never runs the schema. {@link assertStandardSchema} throws where this returns `false`, and
 * {@link createRegistry} reports a registration for which it is `false` as `'invalid-schema'`. A domain package that checks
 * schemas of its own, such as the slot schemas of a recipe, uses it to throw a {@link RegistryError} with its own details.
 */
export function isStandardSchema(schema: unknown): schema is StandardSchemaV1 {
	const standard =
		schema !== null && (typeof schema === 'object' || typeof schema === 'function')
			? (schema as Partial<StandardSchemaV1>)['~standard']
			: undefined;
	return typeof standard?.validate === 'function';
}

/** A Zod schema's own run, which `~standard.validate` calls. */
interface ZodRunnable {
	readonly _zod: {
		run(payload: { value: unknown; issues: unknown[] }, context: object): ZodPayload | Promise<ZodPayload>;
	};
}

interface ZodPayload {
	readonly value: unknown;
	readonly issues: readonly unknown[];
}

const isZodRunnable = (schema: object): schema is ZodRunnable => '_zod' in schema;

/** @remarks The throw is the report of an asynchronous schema, so what its promise later rejects with is handled and not read. */
function assertSynchronous<T>(result: T | PromiseLike<T>): asserts result is T {
	const { then } = (result ?? {}) as Partial<PromiseLike<T>>;
	if (typeof then !== 'function') return;
	then.call(result, undefined, () => undefined);
	throw new Error('Async Standard Schema validation is not supported in this context');
}

/**
 * Validate `value` with a Standard Schema without throwing.
 *
 * @param schema - Standard Schema to run
 * @param value - Input to validate
 * @throws {Error} When the schema validates asynchronously or returns a malformed result
 *
 * @remarks
 * Only synchronous validation is supported, because the callers (registry lookups, form validation,
 * action parsing) need an immediate result.
 *
 * Zod's `~standard.validate` hides an asynchronous or throwing check: it drops the first run, whose rejection nobody can
 * then handle, and starts the check again. A Zod schema is therefore run through its own `_zod.run`, with no `async` flag,
 * so a check hands its promise back and starts once. Zod words its issues in `~standard.validate`, which a refused
 * value goes through as well. An asynchronous transform (not a check) throws Zod's own error, and its promise stays Zod's.
 */
export function safeParseStandardSchema<TInput, TOutput>(
	schema: StandardSchemaV1<TInput, TOutput>,
	value: TInput,
): StandardSchemaSafeParseResult<TOutput> {
	if (isZodRunnable(schema)) {
		const run = schema._zod.run({ value, issues: [] }, {});
		assertSynchronous(run);
		if (run.issues.length === 0) return { success: true, data: run.value as TOutput };
	}
	const result = schema['~standard'].validate(value);
	assertSynchronous(result);
	if (result === null || typeof result !== 'object') {
		throw new Error('Standard Schema validation returned an invalid result');
	}

	if (result.issues !== undefined) {
		return {
			success: false,
			error: {
				issues: [...result.issues],
			},
		};
	}

	return { success: true, data: result.value };
}

/**
 * A Standard Schema that validates with a function, for a check that is not a schema library's.
 *
 * @param validate - Returns `{ value }` for an input that passes, or `{ issues }` for one that does not
 *
 * @remarks
 * The schema reports `schema-engine` as its vendor and is synchronous, as {@link safeParseStandardSchema} requires.
 * `TInput` only types what the schema accepts, so an authoring type can be inferred from it; `validate` still receives `unknown`.
 */
export function standardSchema<TOutput, TInput = unknown>(
	validate: (value: unknown) => StandardSchemaV1.Result<TOutput>,
): StandardSchemaV1<TInput, TOutput> {
	return { '~standard': { version: 1, vendor: 'schema-engine', validate } };
}
