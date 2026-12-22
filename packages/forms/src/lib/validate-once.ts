import { safeParseStandardSchema, standardSchema, type StandardSchemaSafeParseResult } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import * as z from 'zod/mini';
import { zodParsing } from './zod-parsing.js';

/**
 * Zod's `~standard.validate` tries a synchronous parse and, when a check turns out to be asynchronous, parses again: the
 * check runs twice, and the promise of the first run rejects unhandled. The functions here run a Zod schema once, and
 * leave a schema of another library to its own `~standard.validate`.
 */
const isZod = <TOutput>(
	schema: StandardSchemaV1<unknown, TOutput>,
): schema is StandardSchemaV1<unknown, TOutput> & z.ZodMiniType<TOutput> => '_zod' in schema;

const standardResult = <TOutput>(result: z.core.util.SafeParseResult<TOutput>): StandardSchemaV1.Result<TOutput> =>
	result.success ? { value: result.data } : { issues: result.error.issues };

const synchronousSchemas = new WeakMap<z.ZodMiniType, z.ZodMiniType>();

/**
 * `schema` parsed with no `async` flag in its context, not the `false` of `safeParse`: an asynchronous check then returns
 * its promise instead of being started and dropped.
 *
 * @remarks The throw is the report of such a schema, so what the promise later rejects with is not read.
 */
function synchronously(schema: z.ZodMiniType): z.ZodMiniType {
	let made = synchronousSchemas.get(schema);
	if (!made) {
		made = zodParsing((payload, context) => {
			const result = schema._zod.run({ value: payload.value, issues: [] }, { ...context, async: undefined });
			if (result instanceof Promise) {
				result.catch(() => undefined);
				throw new Error(NOT_SYNCHRONOUS);
			}
			payload.value = result.value;
			payload.issues.push(...result.issues);
			return payload;
		});
		synchronousSchemas.set(schema, made);
	}
	return made;
}

const NOT_SYNCHRONOUS = 'A schema here must validate synchronously.';

/** `~standard.validate`, run once, where the answer can be awaited. */
export async function validateOnce<TOutput>(
	schema: StandardSchemaV1<unknown, TOutput>,
	value: unknown,
): Promise<StandardSchemaV1.Result<TOutput>> {
	if (!isZod(schema)) return schema['~standard'].validate(value);
	return standardResult((await z.safeParseAsync(schema, value)) as z.core.util.SafeParseResult<TOutput>);
}

/**
 * `~standard.validate`, run once, where the answer is needed at once.
 *
 * @throws {Error} When the schema validates asynchronously
 */
export function validateSync<TOutput>(
	schema: StandardSchemaV1<unknown, TOutput>,
	value: unknown,
): StandardSchemaV1.Result<TOutput> {
	if (isZod(schema)) {
		return standardResult(z.safeParse(synchronously(schema), value) as z.core.util.SafeParseResult<TOutput>);
	}
	const result = schema['~standard'].validate(value);
	if (result instanceof Promise) {
		result.catch(() => undefined);
		throw new Error(NOT_SYNCHRONOUS);
	}
	return result;
}

/** `safeParseStandardSchema` of the registry, run by {@link validateSync}. */
export function safeParseOnce<TOutput>(
	schema: StandardSchemaV1<unknown, TOutput>,
	value: unknown,
): StandardSchemaSafeParseResult<TOutput> {
	return safeParseStandardSchema(
		standardSchema<TOutput>(() => validateSync(schema, value)),
		value,
	);
}
