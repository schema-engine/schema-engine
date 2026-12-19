import type { StandardJSONSchemaV1, StandardSchemaV1 } from '@standard-schema/spec';
import * as z from 'zod/mini';
import type { JSONSchemaTarget } from '@schema-engine/registry';
import { readStandardJSONSchema } from '@schema-engine/registry/json-schema';
import { isZodType } from './is-zod-type.js';
import type { JSONSchemaObject } from './standard-json-schema.js';

/**
 * The JSON Schema of a field's value schema: Zod (classic or Mini) through the Zod converter, any other schema by its
 * own `~standard.jsonSchema`, `undefined` when it has none.
 *
 * @remarks
 * Zod comes first so a classic and a Mini value schema write the same JSON Schema, with an unrepresentable type (a
 * date) as `{}` rather than an error. This is the export's converter, so only the `@schema-engine/forms/json-schema`
 * entry reaches it; the engine reads a value schema with `valueShapeOf`, which does not.
 */
export function valueJsonSchema(
	schema: StandardSchemaV1,
	io: 'input' | 'output',
	options: StandardJSONSchemaV1.Options & { readonly target: JSONSchemaTarget },
): JSONSchemaObject | undefined {
	if (isZodType(schema)) {
		return z.toJSONSchema(schema, { target: options.target, io, unrepresentable: 'any' }) as JSONSchemaObject;
	}
	return readStandardJSONSchema(schema)?.[io](options);
}
