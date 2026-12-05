import type { StandardJSONSchemaV1, StandardSchemaV1 } from '@standard-schema/spec';
import * as z from 'zod/mini';
import type { JSONSchemaTarget } from '@schema-engine/registry';
import { readStandardJSONSchema } from '@schema-engine/registry/json-schema';
import { isZodType } from './is-zod-type.js';
import type { JSONSchemaObject } from './standard-json-schema.js';
import type { ElementRegistry } from '../registries/index.js';

/**
 * The value schema an element's registration declares for it, or `undefined` for an element with no value of its own
 * (a container, a static element, an unregistered `$type`).
 *
 * @remarks `value` is typed for its own element's config; the registry lookup by `$type` is what makes the call sound.
 */
export function valueSchemaOf(element: object, registry: ElementRegistry): StandardSchemaV1 | undefined {
	const type = '$type' in element && typeof element.$type === 'string' ? element.$type : undefined;
	const registration = type ? registry.get(type) : undefined;
	return registration && 'value' in registration ? registration.value?.(element as never) : undefined;
}

/**
 * The JSON Schema of a field's value schema: Zod (classic or Mini) through the Zod converter, any other schema by its
 * own `~standard.jsonSchema`, `undefined` when it has none.
 *
 * @remarks
 * Zod comes first so a classic and a Mini value schema write the same JSON Schema, with an unrepresentable type (a
 * date) as `{}` rather than an error.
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
