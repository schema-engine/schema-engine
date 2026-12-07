import * as z from 'zod/mini';
import { RegistryError, type JSONSchemaTarget } from '@schema-engine/registry';
import { definitionRef, definitionsKeyword, startsResource } from '@schema-engine/registry/json-schema';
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

/** The name of the definition that holds the root of an action's own schema once the envelope has taken its place. */
const ARGUMENTS_DEFINITION = 'action-arguments';

const DATA_KEYWORDS = new Set(['const', 'enum', 'default', 'examples']);
const NAMED_SCHEMA_KEYWORDS = new Set([
	'properties',
	'patternProperties',
	'$defs',
	'definitions',
	'dependentSchemas',
	'dependencies',
]);
const ROOT_COMBINATORS = ['anyOf', 'oneOf', 'allOf', 'not', 'if'] as const;

/**
 * The keywords of a root the entry carries over: those it writes itself, the annotations, which constrain nothing, and the anchors (`$id` is only a draft-07 fragment here, since any other is refused), which stay in the moved copy for the references to find.
 *
 * @remarks Any other keyword of the root (`minProperties`, `propertyNames`, `unevaluatedProperties`, `dependentRequired`) constrains the entry as a whole, and the entry cannot carry it without guessing, so the root that holds it is refused.
 */
const CARRIED_ROOT_KEYWORDS: ReadonlySet<string> = new Set([
	'type',
	'properties',
	'required',
	'additionalProperties',
	'patternProperties',
	'$defs',
	'definitions',
	'title',
	'description',
	'examples',
	'default',
	'$comment',
	'deprecated',
	'readOnly',
	'writeOnly',
	'$anchor',
	'$dynamicAnchor',
	'$id',
]);

/** A JSON Pointer reference token, written for a URI fragment. */
const pointerToken = (name: string): string => encodeURIComponent(name.replaceAll('~', '~0').replaceAll('/', '~1'));

/**
 * A copy of a schema with each `$ref` that points at its root, `#` or a pointer other than into its definitions, passed
 * through `moved`.
 *
 * @remarks
 * A subschema with an identifier of its own is another resource, whose `#` is its own root, so it is copied as it is.
 * Keywords whose value is data (`const`, `enum`, `default`, `examples`) are copied as they are, and a key of a keyword
 * that maps names to schemas (`properties`) is a name, not a keyword.
 */
function movedReferences(
	node: unknown,
	target: JSONSchemaTarget,
	moved: (ref: string) => string,
	isRoot = true,
): unknown {
	if (Array.isArray(node)) return node.map((item) => movedReferences(item, target, moved, false));
	if (!isPlainObject(node)) return node;
	if (!isRoot && startsResource(node, target)) return structuredClone(node);
	const copy: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(node)) {
		if (key === '$ref' && typeof value === 'string') copy[key] = moved(value);
		else if (DATA_KEYWORDS.has(key)) copy[key] = structuredClone(value);
		else if (NAMED_SCHEMA_KEYWORDS.has(key) && isPlainObject(value)) {
			copy[key] = Object.fromEntries(
				Object.entries(value).map(([name, schema]) => [name, movedReferences(schema, target, moved, false)]),
			);
		} else copy[key] = movedReferences(value, target, moved, false);
	}
	return copy;
}

/** What the root of an action's schema is when it is not a plain object schema, for the message of the refusal. */
function describeRoot(root: JSONSchemaObject, target: JSONSchemaTarget): string | undefined {
	if (startsResource(root, target)) return 'a schema with an $id of its own';
	if (root.$ref !== undefined) return 'a $ref';
	const combinator = ROOT_COMBINATORS.find((keyword) => root[keyword] !== undefined);
	if (combinator !== undefined) return `a schema with ${combinator} at its root`;
	if (root.type !== undefined && root.type !== 'object') return `a schema of type ${JSON.stringify(root.type)}`;
	if (root.type === undefined && !isPlainObject(root.properties)) return 'a schema with no type and no properties';
	const dropped = Object.keys(root).find((keyword) => !CARRIED_ROOT_KEYWORDS.has(keyword));
	if (dropped !== undefined)
		return `a schema with ${dropped} at its root, which the export cannot carry over to the entry`;
	return undefined;
}

/**
 * Adds the keys the engine owns to the JSON Schema an action's own schema wrote for itself, for any schema library.
 *
 * @param own - What the action's `~standard.jsonSchema` returned for the conversion's `io` and `target`
 * @param type - The `$type` of the action
 * @param options - The `io` and `target` the schema was written for, which the envelope is written for too
 * @throws {RegistryError} Code `'action-arguments-not-an-object'` when the root of `own` is not a plain object schema
 *
 * @remarks
 * The counterpart of {@link withActionEnvelope} for a schema that exports itself, since nothing can be composed around
 * it before it converts. The envelope is the same Zod schema, converted for the same `io` and `target`, so the two
 * cannot disagree.
 *
 * The root must be a plain object schema: `type: 'object'`, or `properties`, with no `$ref`, `anyOf`, `oneOf`,
 * `allOf`, `not` or `if` and no `$id` of its own (moving it would change its base). Any other root is refused, since
 * the keys cannot be added to it without guessing what it means; parsing and dispatching the action are unaffected. A
 * root is refused too when it carries a keyword the new root does not carry over (`minProperties`, `maxProperties`,
 * `propertyNames`, `unevaluatedProperties`, `dependentRequired`, `dependentSchemas`, `dependencies`): the export
 * would accept what parsing rejects. Only the keywords listed in `CARRIED_ROOT_KEYWORDS` pass: `type`, `properties`,
 * `required`, `additionalProperties`, `patternProperties`, the definitions, the annotations and the anchors.
 *
 * One path writes every supported schema. The root moves, as it is, to the definition `action-arguments` (a numbered
 * name if the schema defines that one), the references into it, from the root and from its definitions alike, are
 * rewritten to the moved copy, and its own definitions stay where its references expect them. The new root holds the envelope keys and a `$ref` to each property of the
 * moved copy (so a property that is a resource of its own is declared once), the `required` of both, and the
 * `additionalProperties` and `patternProperties` of the original, as references when they are schemas, so a closed
 * object stays closed and admits the envelope keys, and an open one stays open. A key the schema declares itself keeps
 * its own definition. A reference to the root (`next: { $ref: '#' }`) then means the arguments, which carry no
 * envelope, at every nested level.
 */
export function composeActionEnvelope(
	own: JSONSchemaObject,
	type: string,
	options: { readonly io: 'input' | 'output'; readonly target: JSONSchemaTarget },
): JSONSchemaObject {
	const { target } = options;
	const { $schema, ...root } = own;
	const what = describeRoot(root, target);
	if (what !== undefined) {
		throw new RegistryError(
			'action-arguments-not-an-object',
			`The arguments schema of action '${type}' exports as ${what}, so the export cannot add the keys the engine owns (id, $type, enabled, triggers) to it. To export it, make the root of the action's schema an object: an object schema with properties, with no $ref, anyOf, oneOf, allOf, not or if at its root, no $id of its own and no keyword that constrains the object as a whole (minProperties, maxProperties, propertyNames, unevaluatedProperties, dependentRequired, dependentSchemas, dependencies). Parsing and dispatching the action are unaffected.`,
			{ kind: 'Action', $type: type },
		);
	}
	const { $schema: _dialect, ...written } = z.toJSONSchema(z.object(actionEnvelopeShape(type)), {
		...options,
		unrepresentable: 'any',
	}) as JSONSchemaObject;

	const keyword = definitionsKeyword(target);
	const { $defs, definitions, ...schema } = root;
	const authored = {
		...($defs === undefined ? {} : { $defs }),
		...(definitions === undefined ? {} : { definitions }),
	};
	const names = isPlainObject(authored[keyword]) ? authored[keyword] : {};
	let name = ARGUMENTS_DEFINITION;
	for (let count = 1; Object.hasOwn(names, name); count += 1) name = `${ARGUMENTS_DEFINITION}-${count}`;
	const place = definitionRef(target, name);
	const moved = (ref: string) => {
		if (ref === '#') return place;
		if (!ref.startsWith('#/')) return ref;
		const [head = ''] = ref.slice(2).split('/');
		const decoded = decodeURIComponent(head);
		return decoded === '$defs' || decoded === 'definitions' ? ref : `${place}${ref.slice(1)}`;
	};
	const exported = movedReferences(schema, target, moved) as JSONSchemaObject;
	const defined = movedReferences(authored, target, moved) as typeof authored;
	const taken = isPlainObject(defined[keyword]) ? defined[keyword] : {};

	const reference = (path: string) => ({ $ref: `${place}/${path}` });
	const properties = Object.fromEntries(
		Object.keys(isPlainObject(exported.properties) ? exported.properties : {}).map((key) => [
			key,
			reference(`properties/${pointerToken(key)}`),
		]),
	);
	const { additionalProperties, patternProperties } = exported;
	return {
		...($schema === undefined ? {} : { $schema }),
		...defined,
		[keyword]: { ...taken, [name]: exported },
		type: 'object',
		properties: { ...written.properties, ...properties },
		required: Array.from(new Set<string>([...(written.required ?? []), ...(exported.required ?? [])])),
		...(isPlainObject(additionalProperties)
			? { additionalProperties: reference('additionalProperties') }
			: additionalProperties === undefined
				? {}
				: { additionalProperties }),
		...(isPlainObject(patternProperties)
			? {
					patternProperties: Object.fromEntries(
						Object.keys(patternProperties).map((pattern) => [
							pattern,
							reference(`patternProperties/${pointerToken(pattern)}`),
						]),
					),
				}
			: {}),
	};
}
