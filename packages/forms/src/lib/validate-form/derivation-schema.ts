import type { StandardSchemaV1 } from '@standard-schema/spec';
import { valueJsonSchema } from '../value-json-schema.js';
import { isObject } from './source-fields.js';

type Json = Record<string, unknown>;

const jsonOf = (schema: StandardSchemaV1, io: 'input' | 'output'): Json | undefined => {
	try {
		return valueJsonSchema(schema, io, { target: 'draft-2020-12' });
	} catch {
		return undefined;
	}
};

/** The JSON types a subschema allows, with `integer` read as `number`, or `undefined` when it does not say. */
function typesOfJson(json: unknown): string[] | undefined {
	if (!isObject(json)) return undefined;
	const { type, enum: values, const: constant } = json as Json;
	const raw = Array.isArray(values)
		? values.map((item) => (item === null ? 'null' : typeof item))
		: constant !== undefined
			? [constant === null ? 'null' : typeof constant]
			: [type].flat();
	const types = raw
		.filter((item): item is string => typeof item === 'string')
		.map((item) => (item === 'integer' ? 'number' : item));
	return types.length === 0 ? undefined : [...new Set(types)];
}

/** What the `input` schema of a derivation declares: the names of its inputs, which of them are required and the JSON types each takes. */
export interface DeclaredInputs {
	readonly names: readonly string[];
	readonly required: readonly string[];
	/** The types each input takes, or `undefined` for an input whose schema does not say. */
	readonly types: ReadonlyMap<string, readonly string[] | undefined>;
}

/**
 * The inputs an `input` schema declares, read from its JSON Schema, or `undefined` when it has none or is not an object with
 * properties (a union, a record, a schema whose converter throws).
 *
 * @remarks Reading the JSON Schema is how a schema of any Standard Schema library is checked against a document, since the standard says nothing of keys.
 */
export function declaredInputs(schema: StandardSchemaV1): DeclaredInputs | undefined {
	const json = jsonOf(schema, 'input');
	if (!json || !isObject(json.properties)) return undefined;
	const properties = json.properties as Json;
	const names = Object.keys(properties);
	return {
		names,
		required: Array.isArray(json.required)
			? json.required.filter((name): name is string => typeof name === 'string')
			: [],
		types: new Map(names.map((name) => [name, typesOfJson(properties[name])])),
	};
}

/**
 * Whether the output schema of a derivation has a member at the dotted `path`: `'found'`, `'missing'` (a closed object
 * without it, an index into an object, a member of a primitive) or `'unknown'` when the schema cannot say (no JSON Schema, a
 * union, an object that allows other members, an answer a transform made).
 */
export function outputMember(schema: StandardSchemaV1, path: string): 'found' | 'missing' | 'unknown' {
	let current: unknown = jsonOf(schema, 'output');
	for (const segment of path.split('.')) {
		if (!isObject(current)) return 'unknown';
		const json = current as Json;
		if (json.anyOf || json.oneOf || json.allOf || json.$ref || json.not) return 'unknown';
		const types = typesOfJson(json);
		if (!types) return 'unknown';
		if (types.length !== 1) return 'unknown';
		if (types[0] === 'object') {
			const properties = isObject(json.properties) ? (json.properties as Json) : {};
			if (Object.hasOwn(properties, segment)) {
				current = properties[segment];
				continue;
			}
			return json.additionalProperties === false ? 'missing' : 'unknown';
		}
		if (types[0] === 'array') {
			if (!/^\d+$/.test(segment)) return 'missing';
			current = json.items;
			continue;
		}
		return 'missing';
	}
	return 'found';
}

/** Whether a field that holds one of `field`'s JSON types can feed an input that takes one of `member`'s. */
export function acceptsTypes(field: readonly string[], member: readonly string[]): boolean {
	return field.some((type) => member.includes(type));
}
