import type { StandardSchemaV1 } from '@standard-schema/spec';
import * as z from 'zod/mini';
import type { ParsePayload } from 'zod/v4/core';
import { zodParsing } from './zod-parsing.js';

const isZod = <TOutput>(
	schema: StandardSchemaV1<unknown, TOutput>,
): schema is StandardSchemaV1<unknown, TOutput> & z.ZodMiniType<TOutput> => '_zod' in schema;

const standardResult = <TOutput>(result: z.core.util.SafeParseResult<TOutput>): StandardSchemaV1.Result<TOutput> =>
	result.success ? { value: result.data } : { issues: result.error.issues };

/**
 * `~standard.validate` where the answer can be awaited, with each asynchronous check run once.
 *
 * @remarks
 * Zod's own `~standard.validate` tries a synchronous parse first: an asynchronous check then runs twice, and the
 * promise of its first run rejects unhandled. A schema of another library runs as it is. Of several asynchronous checks
 * on one value that reject, Zod awaits only the first, so a check should answer rather than reject.
 */
export async function validateOnce<TOutput>(
	schema: StandardSchemaV1<unknown, TOutput>,
	value: unknown,
): Promise<StandardSchemaV1.Result<TOutput>> {
	if (!isZod(schema)) return schema['~standard'].validate(value);
	return standardResult(await z.safeParseAsync(schema, value));
}

/** A schema that parses to `run`, so that Zod words the issues of a parse already made. */
const alreadyRun = <TOutput>(run: ParsePayload): z.ZodMiniType<TOutput> =>
	zodParsing(() => run) as z.ZodMiniType<TOutput>;

/** @remarks The throw is the report of an asynchronous schema, so what its promise later rejects with is handled and not read. */
function settled<T>(result: T | Promise<T>): T {
	if (!(result instanceof Promise)) return result;
	result.catch(() => undefined);
	throw new Error('Async Standard Schema validation is not supported in this context');
}

/**
 * `~standard.validate` where the answer is needed at once, with each check run once.
 *
 * @throws {Error} When the schema validates asynchronously
 *
 * @remarks
 * A Zod schema runs as in `safeParseStandardSchema` of the registry, and its issues are worded here from that one run,
 * since a refused row of a long list must not be checked again for its text.
 */
export function validateSync<TOutput>(
	schema: StandardSchemaV1<unknown, TOutput>,
	value: unknown,
): StandardSchemaV1.Result<TOutput> {
	if (!isZod(schema)) return settled(schema['~standard'].validate(value));
	return standardResult(z.safeParse(alreadyRun<TOutput>(settled(schema._zod.run({ value, issues: [] }, {}))), value));
}
