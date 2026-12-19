import type { StandardSchemaV1 } from '@standard-schema/spec';
import { globalRegistry, type $ZodType } from 'zod/v4/core';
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

/** A check of a Zod schema: `min_length`, `greater_than`, `string_format`, `number_format` and the like. */
interface ZodCheckDefinition {
	readonly check: string;
	readonly format?: string;
}

/**
 * The checks a Zod schema carries, a format schema (`z.email()`) being its own first check.
 *
 * @remarks The converter writes `minLength`, `minimum`, `format`, `pattern` and the like from these, and a union of
 * schemas that carry none is folded into one `type` list, so which of them a schema has decides the shape.
 */
function checksOf(schema: $ZodType): ZodCheckDefinition[] {
	const own = schema._zod.traits.has('$ZodCheck') ? [schema as unknown as ZodCheck] : [];
	const listed = (schema._zod.def as { readonly checks?: readonly ZodCheck[] }).checks ?? [];
	return [...own, ...listed].map((check) => check._zod.def);
}

interface ZodCheck {
	readonly _zod: { readonly def: ZodCheckDefinition };
}

/**
 * Stands for the length, range, format and pattern keywords the converter writes for a schema with checks.
 *
 * @remarks Their values are not read, but a node that holds one is not a bare type, which a union of bare types
 * folds into one `type` list, so a node with checks must hold a keyword for that fold to leave it alone.
 */
const CONSTRAINED = { constrained: true } as const;

const LENGTH_CHECKS = ['min_length', 'max_length', 'length_equals'];
const STRING_CHECKS = [...LENGTH_CHECKS, 'string_format'];
const NUMBER_CHECKS = ['greater_than', 'less_than', 'multiple_of', 'number_format'];

/** The members of a Zod definition that {@link readZodShape} follows. */
interface ZodDefinition {
	readonly type: string;
	readonly innerType?: $ZodType;
	readonly in?: $ZodType;
	readonly out?: $ZodType;
	readonly element?: $ZodType;
	readonly items?: readonly $ZodType[];
	readonly rest?: $ZodType | null;
	readonly shape?: Readonly<Record<string, $ZodType>>;
	readonly catchall?: $ZodType;
	readonly keyType?: $ZodType;
	readonly valueType?: $ZodType;
	readonly partial?: boolean;
	readonly options?: readonly $ZodType[];
	readonly inclusive?: boolean;
	readonly entries?: Readonly<Record<string, string | number>>;
	readonly values?: readonly unknown[];
	readonly left?: $ZodType;
	readonly right?: $ZodType;
}

/**
 * `anyOf` of the options, or for options that are all a bare `type` the one `type` list that says the same, as the
 * converter writes it.
 */
function anyOf(options: readonly JSONSchemaObject[]): JSONSchemaObject {
	const types: string[] = [];
	for (const option of options) {
		const keys = Object.keys(option);
		if (keys.length !== 1 || keys[0] !== 'type') return { anyOf: options };
		for (const type of [option.type].flat()) {
			if (typeof type !== 'string') return { anyOf: options };
			if (!types.includes(type)) types.push(type);
		}
	}
	if (options.length === 0) return { anyOf: options };
	return { type: types.length === 1 ? types[0] : types };
}

/** The keys an object the converter closes over writes, so that two objects that share them are one object. */
const FOLDABLE = new Set(['type', 'properties', 'required', 'additionalProperties']);

const sameJson = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right);

/** What a member says of a key it does not declare: its `catchall`, when it has one. */
function undeclaredConstraint(member: JSONSchemaObject): unknown {
	const extra = member.additionalProperties;
	return typeof extra === 'object' && extra !== null && Object.keys(extra).length > 0 ? extra : undefined;
}

/** The parts of a key that each member constrains, each written once. */
function distinctParts(members: readonly JSONSchemaObject[], key: string): unknown[] {
	const parts: unknown[] = [];
	for (const member of members) {
		const part = member.properties?.[key] ?? undeclaredConstraint(member);
		if (part !== undefined && !parts.some((seen) => sameJson(seen, part))) parts.push(part);
	}
	return parts;
}

/**
 * The one object that object members describe together, as the converter folds an intersection, or `undefined` when a
 * member holds a keyword that is not about its keys.
 */
function foldObjects(members: readonly unknown[]): JSONSchemaObject | undefined {
	const objects: JSONSchemaObject[] = [];
	for (const member of members) {
		if (typeof member !== 'object' || member === null) return undefined;
		const object = member as JSONSchemaObject;
		if (object.type !== 'object' || !Object.keys(object).every((key) => FOLDABLE.has(key))) return undefined;
		objects.push(object);
	}
	const properties: Record<string, unknown> = {};
	for (const object of objects) {
		for (const key of Object.keys(object.properties ?? {})) {
			if (Object.hasOwn(properties, key)) continue;
			const parts = distinctParts(objects, key);
			properties[key] = parts.length === 1 ? parts[0] : (foldObjects(parts) ?? { allOf: parts });
		}
	}
	const required = [...new Set(objects.flatMap((object) => object.required ?? []))];
	const constraints: unknown[] = [];
	for (const object of objects) {
		const constraint = undeclaredConstraint(object);
		if (constraint !== undefined && !constraints.some((seen) => sameJson(seen, constraint)))
			constraints.push(constraint);
	}
	const closed = objects.every((object) => object.additionalProperties === false);
	return {
		type: 'object',
		properties,
		...(required.length > 0 && { required }),
		...(closed
			? { additionalProperties: false }
			: constraints.length > 0 && {
					additionalProperties: constraints.length === 1 ? constraints[0] : { allOf: constraints },
				}),
	};
}

const UNION_KEYS = ['oneOf', 'anyOf'] as const;

/** The intersection of two schemas as the converter writes it: object members folded into one, else `allOf`. */
function intersectionShape(left: JSONSchemaObject, right: JSONSchemaObject): JSONSchemaObject {
	const simple = (value: JSONSchemaObject): boolean => 'allOf' in value && Object.keys(value).length === 1;
	const members: JSONSchemaObject[] = [
		...(simple(left) ? (left.allOf as JSONSchemaObject[]) : [left]),
		...(simple(right) ? (right.allOf as JSONSchemaObject[]) : [right]),
	];
	const open = { allOf: members };
	const unions = members.filter((member) => UNION_KEYS.some((key) => Array.isArray(member[key])));
	const [union] = unions;
	if (union === undefined) return foldObjects(members) ?? open;
	const keyword = UNION_KEYS.find((key) => Array.isArray(union[key]));
	if (keyword === undefined || Object.keys(union).length !== 1) return open;
	const rest = members.filter((member) => member !== union);
	const branches = (union[keyword] as unknown[]).map((branch) => foldObjects([...rest, branch]));
	return branches.every((branch) => branch !== undefined) ? { [keyword]: branches } : open;
}

/** The type keyword a list of scalars shares, as Zod writes it for an `enum` or a multi-value `literal`. */
function sharedType(values: readonly unknown[]): { type?: string } {
	for (const type of ['number', 'string', 'boolean'] as const) {
		if (values.every((value) => typeof value === type)) return { type };
	}
	return values.every((value) => value === null) ? { type: 'null' } : {};
}

function literalShape(values: readonly unknown[]): JSONSchemaObject {
	const kept = values.flatMap((value) =>
		value === undefined ? [] : [typeof value === 'bigint' ? Number(value) : value],
	);
	if (kept.length === 0) return values.length === 0 ? { not: {} } : {};
	const [only] = kept;
	if (kept.length === 1) return { type: only === null ? 'null' : typeof only, const: only };
	return { ...sharedType(kept), enum: kept };
}

function enumShape(entries: Readonly<Record<string, string | number>>): JSONSchemaObject {
	const numbers = Object.values(entries).filter((value) => typeof value === 'number');
	const values = Object.entries(entries)
		.filter(([key]) => !numbers.includes(Number(key)))
		.map(([, value]) => value);
	return values.length === 0 ? { not: {} } : { ...sharedType(values), enum: values };
}

/**
 * Whether a key of an object may be left out of its input: the `optin` of the schema, looked through the wrappers whose
 * own input is not the key's (a transform that reads an absent key, a `catch`).
 */
function inputOptin(schema: $ZodType): unknown {
	const def = schema._zod.def as ZodDefinition;
	if (def.type === 'pipe' && def.in?._zod.traits.has('$ZodTransform') && def.out) return inputOptin(def.out);
	if (def.type === 'catch' && def.innerType) return inputOptin(def.innerType);
	return schema._zod.optin;
}

/**
 * Whether a schema transforms its input, so that a `default` or an example describes its output and the input side of
 * the converter leaves it out.
 */
function isTransforming(schema: $ZodType, seen: Set<$ZodType>): boolean {
	if (seen.has(schema)) return false;
	seen.add(schema);
	const def = schema._zod.def as ZodDefinition;
	const check = (inner: $ZodType | null | undefined): boolean => inner != null && isTransforming(inner, seen);
	switch (def.type) {
		case 'transform':
			return true;
		case 'array':
			return check(def.element);
		case 'lazy':
			return check((schema._zod as { readonly innerType?: $ZodType }).innerType);
		case 'promise':
		case 'optional':
		case 'nonoptional':
		case 'nullable':
		case 'readonly':
		case 'default':
		case 'prefault':
		case 'catch':
			return check(def.innerType);
		case 'intersection':
			return check(def.left) || check(def.right);
		case 'set':
			return check(def.valueType);
		case 'record':
		case 'map':
			return check(def.keyType) || check(def.valueType);
		case 'pipe':
			return schema._zod.traits.has('$ZodCodec') || check(def.in) || check(def.out);
		case 'object':
			return Object.values(def.shape ?? {}).some(check);
		case 'union':
			return (def.options ?? []).some(check);
		case 'tuple':
			return (def.items ?? []).some(check) || check(def.rest);
		default:
			return false;
	}
}

/**
 * The part of a Zod schema's JSON Schema that the engine reads, written without Zod's converter.
 *
 * @remarks
 * A schema that is being read again (a `z.lazy` that refers to itself) is `{}`, as is a type with no JSON Schema (a
 * date, a custom type, a transform) and the `unrepresentable: 'any'` of the converter does the same. Writes what the
 * converter writes for the keywords `valueKindOf` and `formDataValues` read: `type`, `enum`, `const`, `anyOf`,
 * `oneOf`, `allOf`, `not`, `items`, `prefixItems`, `properties`, `required` and `additionalProperties`. `io` decides which side of a `pipe` is read.
 */
function readZodShape(schema: $ZodType, io: 'input' | 'output', reading: readonly $ZodType[]): JSONSchemaObject {
	if (reading.includes(schema)) return {};
	const next = [...reading, schema];
	const read = (inner: $ZodType | undefined): JSONSchemaObject => (inner ? readZodShape(inner, io, next) : {});
	const def = schema._zod.def as ZodDefinition;
	const checks = checksOf(schema);
	const json = ((): JSONSchemaObject => {
		switch (def.type) {
			case 'template_literal':
				return { type: 'string', pattern: '' };
			case 'string':
				return {
					type: 'string',
					...(checks.some((check) => STRING_CHECKS.includes(check.check)) && CONSTRAINED),
				};
			case 'number':
				return {
					type: checks.some((check) => check.format?.includes('int')) ? 'integer' : 'number',
					...(checks.some((check) => NUMBER_CHECKS.includes(check.check)) && CONSTRAINED),
				};
			case 'boolean':
			case 'success':
				return { type: 'boolean' };
			case 'null':
				return { type: 'null' };
			case 'never':
				return { not: {} };
			case 'file':
				return { type: 'string', format: 'binary' };
			case 'enum':
				return enumShape(def.entries ?? {});
			case 'literal':
				return literalShape(def.values ?? []);
			case 'array':
				return {
					type: 'array',
					items: read(def.element),
					...(checks.some((check) => LENGTH_CHECKS.includes(check.check)) && CONSTRAINED),
				};
			case 'tuple': {
				const items = def.items ?? [];
				let required = items.length;
				while (required > 0) {
					const item = items[required - 1]!;
					if ((io === 'input' ? inputOptin(item) !== undefined : item._zod.optout === 'optional') === false)
						break;
					required--;
				}
				return {
					type: 'array',
					prefixItems: items.map(read),
					items: def.rest ? read(def.rest) : false,
					...((required > 0 || !def.rest || checks.some((check) => LENGTH_CHECKS.includes(check.check))) && {
						minItems: required,
					}),
					...(!def.rest && { maxItems: items.length }),
				};
			}
			case 'object': {
				const shape = def.shape ?? {};
				const required = Object.keys(shape).filter((key) =>
					io === 'input' ? inputOptin(shape[key]!) === undefined : shape[key]!._zod.optout === undefined,
				);
				return {
					type: 'object',
					properties: Object.fromEntries(Object.entries(shape).map(([key, value]) => [key, read(value)])),
					...(required.length > 0 && { required }),
					...(def.catchall
						? { additionalProperties: def.catchall._zod.def.type === 'never' ? false : read(def.catchall) }
						: io === 'output' && { additionalProperties: false }),
				};
			}
			case 'record': {
				const keys = [...(def.keyType?._zod.values ?? [])].filter(
					(key) => typeof key === 'string' || typeof key === 'number',
				);
				const omittable =
					io === 'input' && def.valueType !== undefined && inputOptin(def.valueType) !== undefined;
				return {
					type: 'object',
					propertyNames: read(def.keyType),
					additionalProperties: read(def.valueType),
					...(keys.length > 0 && !def.partial && !omittable && { required: keys.map(String) }),
				};
			}
			case 'union':
				return def.inclusive === false
					? { oneOf: (def.options ?? []).map(read) }
					: anyOf((def.options ?? []).map(read));
			case 'intersection':
				return intersectionShape(read(def.left), read(def.right));
			case 'nullable':
				return anyOf([read(def.innerType), { type: 'null' }]);
			case 'optional':
			case 'nonoptional':
			case 'promise':
				return read(def.innerType);
			case 'default':
			case 'catch':
				return { ...read(def.innerType), default: null };
			case 'prefault':
				return io === 'input' ? { ...read(def.innerType), default: null } : read(def.innerType);
			case 'readonly':
				return { ...read(def.innerType), readOnly: true };
			case 'lazy':
				return read((schema._zod as { readonly innerType?: $ZodType }).innerType);
			case 'pipe':
				return read(io === 'input' && def.in?._zod.def.type !== 'transform' ? def.in : def.out);
			default:
				return {};
		}
	})();
	const written: JSONSchemaObject = { ...json, ...globalRegistry.get(schema) };
	if (io !== 'input' || !isTransforming(schema, new Set())) return written;
	const { default: _default, examples: _examples, ...rest } = written;
	return def.type === 'prefault' ? { ...rest, default: null } : rest;
}

/**
 * What a field's value schema says of the value, as the part of a JSON Schema the engine reads: the types it allows,
 * its `enum` or `const`, the members of a union and the items and properties of a list or an object. `undefined` when
 * the schema is not Zod and has no `~standard.jsonSchema`.
 *
 * @remarks
 * This is not the export. Zod (classic or Mini) is read from its definition, so the converter that writes the whole
 * document (`@schema-engine/forms/json-schema`) stays out of an app that only validates and renders a form. Any other
 * schema is read through its own `~standard.jsonSchema`, for the `draft-2020-12` target. A type with no JSON Schema
 * reads as `{}`, as the converter writes it with `unrepresentable: 'any'`.
 */
export function valueShapeOf(schema: StandardSchemaV1, io: 'input' | 'output'): JSONSchemaObject | undefined {
	if (isZodType(schema)) return readZodShape(schema as unknown as $ZodType, io, []);
	return readStandardJSONSchema(schema)?.[io]({ target: 'draft-2020-12' });
}
