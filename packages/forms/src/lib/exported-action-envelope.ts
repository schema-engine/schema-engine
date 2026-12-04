import * as z from 'zod/mini';
import type { JSONSchemaTarget } from '@schema-engine/registry';
import type { JSONSchemaObject } from './standard-json-schema.js';
import { isPlainObject } from './is-plain-object.js';
import { FormActionTriggerOptions, FormActionTriggerSchema } from '../actions/triggers.js';

/**
 * The items of `triggers` as the export lists them: a trigger name, or an object with the `trigger` and the options that trigger takes.
 *
 * @remarks Written from {@link FormActionTriggerOptions}, the value `parseActions` checks the items against, so the two cannot disagree.
 */
function triggerItemSchema(): z.ZodMiniType {
	return z.union([
		FormActionTriggerSchema,
		...FormActionTriggerSchema.options.map((trigger) =>
			z.strictObject({ trigger: z.literal(trigger), ...FormActionTriggerOptions[trigger]?._zod.def.shape }),
		),
	]);
}

function actionEnvelopeShape(type: string) {
	return {
		id: z.string().check(z.minLength(1), z.describe('Unique identifier for this action within the form.')),
		$type: z.literal(type),
		enabled: z.optional(z.boolean()).check(z.describe('Whether this action runs. Defaults to true.')),
		triggers: z
			.optional(z.array(triggerItemSchema()))
			.check(z.describe("Triggers that replace the action's default triggers for this entry.")),
	};
}

/**
 * Adds the keys the engine owns to an action schema for a JSON Schema export.
 *
 * @remarks
 * A registration's schema lists the action's own arguments only, because `parseActions` checks `id`, `$type`,
 * `enabled` and `triggers` itself. The export is what an editor reads, so it lists them too. The result is for
 * export only: parse with the original. An object schema is cloned with the original as its parent, so the title and
 * description registered for it still apply; any other schema is intersected with the envelope.
 */
export function withActionEnvelope(schema: z.ZodMiniType, type: string): z.ZodMiniType {
	const envelope = actionEnvelopeShape(type);
	if (schema._zod.def.type === 'object') {
		const object = schema as z.ZodMiniObject;
		return z.core.clone(
			object,
			{ ...object._zod.def, shape: { ...envelope, ...object._zod.def.shape } },
			{ parent: true },
		);
	}
	return z.intersection(z.object(envelope), schema);
}

/**
 * Adds the keys the engine owns to the JSON Schema an action's own schema wrote for itself, for any schema library.
 *
 * @param own - What the action's `~standard.jsonSchema` returned for the conversion's `io` and `target`
 * @param type - The `$type` of the action
 * @param options - The `io` and `target` the schema was written for, which the envelope is written for too
 *
 * @remarks
 * The counterpart of {@link withActionEnvelope} for a schema that exports itself, since nothing can be composed around
 * it before it converts. The envelope is the same Zod schema, converted for the same `io` and `target`, so the two
 * cannot disagree. A schema that describes an object has the envelope keys added to its `properties` and `required`, the
 * way `withActionEnvelope` adds them to an object schema, so a schema closed over its own arguments (`additionalProperties:
 * false`) accepts them; a key the schema declares itself keeps its own definition. Any other schema (a reference, a
 * union) is paired with the envelope in `allOf`, as `withActionEnvelope` intersects it, and its `$defs` and
 * `definitions` stay at the root so its references still resolve there.
 */
export function composeActionEnvelope(
	own: JSONSchemaObject,
	type: string,
	options: { readonly io: 'input' | 'output'; readonly target: JSONSchemaTarget },
): JSONSchemaObject {
	const { $schema: _dialect, ...envelope } = z.toJSONSchema(z.object(actionEnvelopeShape(type)), {
		...options,
		unrepresentable: 'any',
	}) as JSONSchemaObject;
	if (own.type === 'object' || isPlainObject(own.properties)) {
		const properties: Record<string, unknown> = { ...envelope.properties, ...own.properties };
		const required = new Set<string>([...(envelope.required ?? []), ...(own.required ?? [])]);
		return { ...own, properties, required: Array.from(required) };
	}
	const { $schema, $defs, definitions, ...rest } = own;
	return {
		...($schema === undefined ? {} : { $schema }),
		...($defs === undefined ? {} : { $defs }),
		...(definitions === undefined ? {} : { definitions }),
		allOf: [envelope, rest],
	};
}
