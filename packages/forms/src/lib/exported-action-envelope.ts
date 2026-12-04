import * as z from 'zod/mini';
import type { JSONSchemaTarget } from '@schema-engine/registry';
import { definitionRef, definitionsKeyword, idKeyword, startsResource } from '@schema-engine/registry/json-schema';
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
const isDefinitionsKeyword = (keyword: string) => keyword === '$defs' || keyword === 'definitions';

/**
 * A copy of a schema with `rewrite` applied to each string keyword of its root resource, which drops the keyword when it
 * returns `undefined`.
 *
 * @remarks
 * A subschema with an identifier of its own is another resource, whose references and anchors are relative to it, so it
 * is copied as it is. Keywords whose value is data (`const`, `enum`, `default`, `examples`) are copied as they are, and a
 * key of a keyword that maps names to schemas (`properties`) is a name, not a keyword.
 */
function mapKeywords(
	node: unknown,
	target: JSONSchemaTarget,
	rewrite: (keyword: string, value: string) => string | undefined,
	isRoot = true,
): unknown {
	if (Array.isArray(node)) return node.map((item) => mapKeywords(item, target, rewrite, false));
	if (!isPlainObject(node)) return node;
	if (!isRoot && startsResource(node, target)) return structuredClone(node);
	const copy: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(node)) {
		if (typeof value === 'string') {
			const written = rewrite(key, value);
			if (written !== undefined) copy[key] = written;
		} else if (DATA_KEYWORDS.has(key)) copy[key] = structuredClone(value);
		else if (NAMED_SCHEMA_KEYWORDS.has(key) && isPlainObject(value)) {
			copy[key] = Object.fromEntries(
				Object.entries(value).map(([name, schema]) => [name, mapKeywords(schema, target, rewrite, false)]),
			);
		} else copy[key] = mapKeywords(value, target, rewrite, false);
	}
	return copy;
}

/** The names the root of a schema declares as anchors: `$anchor`, `$dynamicAnchor` and a fragment identifier. */
function rootAnchors(root: JSONSchemaObject, target: JSONSchemaTarget): Set<string> {
	const names = new Set<string>();
	const identifier = root[idKeyword(target)];
	if (typeof identifier === 'string' && identifier.startsWith('#')) names.add(identifier.slice(1));
	for (const keyword of ['$anchor', '$dynamicAnchor']) {
		if (typeof root[keyword] === 'string') names.add(root[keyword]);
	}
	return names;
}

/**
 * Whether a `$ref` points at the root or into it, other than into its definitions: `#`, `#/properties/next`, or an
 * anchor the root declares. A pointer into `$defs` or `definitions` names a definition, which keeps its place.
 */
function pointsAtRoot(ref: string, anchors: ReadonlySet<string>): boolean {
	if (ref === '#') return true;
	if (!ref.startsWith('#')) return false;
	if (!ref.startsWith('#/')) return anchors.has(ref.slice(1));
	const [head = ''] = ref.slice(2).split('/');
	return !isDefinitionsKeyword(decodeURIComponent(head));
}

/** A copy of a schema without the anchors it declares, which a second copy of the schema must not declare again. */
function withoutAnchors(schema: JSONSchemaObject, target: JSONSchemaTarget): JSONSchemaObject {
	const identifier = idKeyword(target);
	return mapKeywords(schema, target, (keyword, value) => {
		if (keyword === '$anchor' || keyword === '$dynamicAnchor') return undefined;
		return keyword === identifier && value.startsWith('#') ? undefined : value;
	}) as JSONSchemaObject;
}

/** The schema a local JSON Pointer `$ref` names in `document`, when it names an object. */
function resolveLocal(document: JSONSchemaObject, ref: string): JSONSchemaObject | undefined {
	if (!ref.startsWith('#/')) return undefined;
	let node: unknown = document;
	for (const token of ref.slice(2).split('/')) {
		if (!isPlainObject(node)) return undefined;
		const key = decodeURIComponent(token).replaceAll('~1', '/').replaceAll('~0', '~');
		node = Object.hasOwn(node, key) ? node[key] : undefined;
	}
	return isPlainObject(node) ? node : undefined;
}

const describesObject = (schema: JSONSchemaObject) => schema.type === 'object' || isPlainObject(schema.properties);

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
 * cannot disagree.
 *
 * It never changes what `#` or a `$ref` of `own` points at: a schema that refers to its own root (`next: { $ref: '#' }`)
 * means the arguments there, which do not carry the envelope. Such a root moves, with the references into it rewritten,
 * to the definition `action-arguments` (a numbered name if the schema defines that one), and the new root is the entry
 * the engine reads. A root with no reference into it stays where it is.
 *
 * The new root is built from the arguments object, when there is one: the root, or the object a root `$ref` names. Its
 * keywords are copied with the envelope keys added to `properties` and `required`, so an object closed over its own
 * arguments (`additionalProperties: false`) admits the envelope and still refuses any other key, and an open one stays
 * open for `io: 'output'`, where the envelope itself is closed and so is not copied. A key the schema declares itself
 * keeps its own definition. Anything else (a union, a reference to one) is paired with the open envelope in `allOf`.
 * A root with an identifier of its own is a resource that resolves itself, so it is paired as it is; an object closed
 * over its keys, in a resource of its own, refuses the envelope keys.
 */
export function composeActionEnvelope(
	own: JSONSchemaObject,
	type: string,
	options: { readonly io: 'input' | 'output'; readonly target: JSONSchemaTarget },
): JSONSchemaObject {
	const { target } = options;
	const { $schema: _dialect, ...written } = z.toJSONSchema(z.object(actionEnvelopeShape(type)), {
		...options,
		unrepresentable: 'any',
	}) as JSONSchemaObject;
	const { additionalProperties: _closed, ...envelope } = written;
	const { $schema, ...body } = own;
	const dialect = $schema === undefined ? {} : { $schema };
	if (startsResource(body, target)) return { ...dialect, allOf: [envelope, body] };

	const keyword = definitionsKeyword(target);
	const anchors = rootAnchors(body, target);
	let moved = false;
	mapKeywords(body, target, (name, value) => {
		if (name === '$ref' && pointsAtRoot(value, anchors)) moved = true;
		return value;
	});
	let root = body;
	let reference: string | undefined;
	if (moved) {
		const taken = isPlainObject(body[keyword]) ? body[keyword] : {};
		let name = ARGUMENTS_DEFINITION;
		for (let count = 1; Object.hasOwn(taken, name); count += 1) name = `${ARGUMENTS_DEFINITION}-${count}`;
		const place = definitionRef(target, name);
		reference = place;
		const rewritten = mapKeywords(body, target, (key, value) => {
			if (key !== '$ref' || !value.startsWith('#')) return value;
			if (value === '#') return place;
			return value.startsWith('#/') && pointsAtRoot(value, anchors) ? `${place}${value.slice(1)}` : value;
		}) as JSONSchemaObject;
		const { $defs: _defs, definitions: _definitions, ...schema } = rewritten;
		root = {
			...rewritten,
			[keyword]: { ...(isPlainObject(rewritten[keyword]) ? rewritten[keyword] : {}), [name]: schema },
		};
	}
	const { $defs, definitions, ...schema } = root;
	const definitionsOf = {
		...($defs === undefined ? {} : { $defs }),
		...(definitions === undefined ? {} : { definitions }),
	};
	const { $ref, ...siblings } = schema;
	const named = typeof $ref === 'string' ? resolveLocal(root, $ref) : undefined;
	const layers = $ref === undefined ? [siblings] : named === undefined ? [] : [named, siblings];
	const isArguments = layers.some(describesObject) && !layers.some((layer) => startsResource(layer, target));
	if (isArguments) {
		const copies = moved || $ref !== undefined ? layers.map((layer) => withoutAnchors(layer, target)) : layers;
		const properties: Record<string, unknown> = { ...envelope.properties };
		const required = new Set<string>(envelope.required ?? []);
		for (const layer of copies) {
			Object.assign(properties, layer.properties);
			for (const key of layer.required ?? []) required.add(key);
		}
		return {
			...dialect,
			...definitionsOf,
			...Object.assign({}, ...copies),
			properties,
			required: Array.from(required),
		};
	}
	return {
		...dialect,
		...definitionsOf,
		allOf: [envelope, reference === undefined ? schema : { $ref: reference }],
	};
}
