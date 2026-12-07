import type { JSONSchemaTarget } from '@schema-engine/registry';
import { definitionRef, definitionsKeyword, startsResource } from '@schema-engine/registry/json-schema';
import { isPlainObject } from './is-plain-object.js';
import type { JSONSchemaObject } from './standard-json-schema.js';

/** Keywords whose value is one subschema. */
const SCHEMA_KEYWORDS = new Set([
	'items',
	'additionalItems',
	'additionalProperties',
	'not',
	'if',
	'then',
	'else',
	'contains',
	'propertyNames',
	'unevaluatedItems',
	'unevaluatedProperties',
	'contentSchema',
]);

/** Keywords whose value is a list of subschemas (`items` too, as draft-04 and draft-07 write a tuple). */
const SCHEMA_LIST_KEYWORDS = new Set(['allOf', 'anyOf', 'oneOf', 'prefixItems', 'items']);

/** Keywords whose value maps names to subschemas (a `dependencies` entry may be a list of names instead). */
const SCHEMA_MAP_KEYWORDS = new Set(['properties', 'patternProperties', 'dependentSchemas', 'dependencies']);

/** Keywords that tie a schema to where it is written: a subschema that holds one is never moved. */
const PLACE_KEYWORDS = new Set([
	'$id',
	'$anchor',
	'$dynamicAnchor',
	'$dynamicRef',
	'$recursiveAnchor',
	'$recursiveRef',
]);

/** One place a subschema is written: the object or list that holds it, and its key there. */
interface Occurrence {
	readonly node: JSONSchemaObject;
	readonly holder: Record<string, unknown> | unknown[];
	readonly key: string | number;
	/** JSON with sorted keys, so two subschemas that differ only in key order read the same. */
	readonly text: string;
	readonly children: Occurrence[];
	/** The name of the definition it is, for a definition the document had. */
	readonly definition?: string;
	/** A local pointer reads through it, so replacing it would leave the pointer pointing at nothing. */
	readonly pinned: boolean;
	/** Holds an identifier or an anchor, or sits in a resource of its own, so it stays where it is. */
	readonly fixed: boolean;
	/** Replaced by a reference, with every subschema in it. */
	gone: boolean;
}

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The keys of an object as `JSON.stringify` writes them, sorted: one whose value is `undefined` is left out. */
const writtenKeys = (value: Record<string, unknown>): string[] =>
	Object.keys(value)
		.filter((key) => value[key] !== undefined)
		.toSorted(compareText);

/** JSON with the keys of every object sorted. */
function canonicalJSON(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonicalJSON).join(',')}]`;
	if (!isPlainObject(value)) return JSON.stringify(value) ?? 'null';
	return `{${writtenKeys(value)
		.map((key) => `${JSON.stringify(key)}:${canonicalJSON(value[key])}`)
		.join(',')}}`;
}

/** Keywords whose value is data, so a `$ref` key inside it is not a reference. */
const DATA_KEYWORDS = new Set(['const', 'enum', 'default', 'examples']);

/** Keywords whose value maps names to schemas, the definitions included. */
const NAMED_KEYWORDS = new Set([...SCHEMA_MAP_KEYWORDS, '$defs', 'definitions']);

/**
 * Every node a local pointer of the document passes through on its way to its target, the target excluded: a node
 * that cannot be replaced by a reference, or the pointer would point at nothing.
 *
 * @remarks Every `$ref` outside data is read, wherever it sits, so a key named `$ref` under `properties` pins too much
 * rather than too little. A key of a map of named schemas (`properties`, the definitions) is a name, never a keyword,
 * so a property named `default` is read as a schema.
 */
function pointerPassages(document: JSONSchemaObject): Set<object> {
	const passed = new Set<object>();
	const read = (value: unknown, named = false): void => {
		if (Array.isArray(value)) value.forEach((item) => read(item));
		if (!isPlainObject(value)) return;
		for (const [key, child] of Object.entries(value)) {
			if (named) read(child);
			else if (DATA_KEYWORDS.has(key)) continue;
			else if (key === '$ref' && typeof child === 'string' && child.startsWith('#/')) {
				for (const node of nodesOnPointer(document, child)) passed.add(node);
			} else read(child, NAMED_KEYWORDS.has(key));
		}
	};
	read(document);
	return passed;
}

/**
 * A 53-bit hash of text, written in base 36 (cyrb53, public domain).
 *
 * @remarks Synchronous and the same in every runtime, which Web Crypto's `digest` is not, and the export runs in a
 * browser as well as on a server.
 */
function hashText(text: string): string {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let index = 0; index < text.length; index++) {
		const code = text.charCodeAt(index);
		h1 = Math.imul(h1 ^ code, 2654435761);
		h2 = Math.imul(h2 ^ code, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(11, '0');
}

/** The readable part of a definition's name: its `title`, else its `type`, else `schema`. */
function nameHint(node: JSONSchemaObject): string {
	const hint = typeof node.title === 'string' ? node.title : typeof node.type === 'string' ? node.type : 'schema';
	return (
		hint
			.toLowerCase()
			.replaceAll(/[^a-z0-9]+/g, '-')
			.replaceAll(/^-|-$/g, '') || 'schema'
	);
}

/** The length of `{"$ref":"<ref>"}`. */
const refSize = (ref: string): number => JSON.stringify({ $ref: ref }).length;

/** The length of `"<name>":<schema>,` under the definitions. */
const definitionSize = (name: string, text: string): number => JSON.stringify(name).length + text.length + 2;

/** A pointer reference token as the document names it: percent-decoded, then `~1` and `~0` unescaped. */
function unescapedToken(token: string): string | undefined {
	try {
		return decodeURIComponent(token).replaceAll('~1', '/').replaceAll('~0', '~');
	} catch {
		return undefined;
	}
}

/**
 * The schema nodes a local pointer passes through on its way to its target, the target excluded.
 *
 * @remarks A token that does not decode (a stray `%`) points at nothing, so the walk stops there, as it does where
 * the pointer leaves the document.
 */
function nodesOnPointer(document: JSONSchemaObject, pointer: string): object[] {
	const passed: object[] = [];
	let current: unknown = document;
	for (const token of pointer.slice(2).split('/')) {
		const key = unescapedToken(token);
		if (current === null || typeof current !== 'object' || key === undefined) break;
		passed.push(current);
		current = (current as Record<string, unknown>)[key];
	}
	return passed;
}

/**
 * Define every subschema a JSON Schema document writes more than once a single time, under the document's
 * definitions, and refer to it from each place it was written.
 *
 * @param document - The document, changed in place and returned
 * @param target - The target it was written for, which decides the keyword of its definitions
 *
 * @remarks
 * A subschema is the value of a keyword that holds schemas (`properties`, `items`, `anyOf` and the like); the value of
 * any other keyword (data such as `const`, `enum`, `default` and `examples`, or an annotation) is never one. Two subschemas are the same when their JSON
 * is, keys in any order, so a reference to one validates exactly as the other did: the pass is lossless.
 *
 * The pass assumes every reference the document writes is a fragment (`#/...`) of its root, as the export writes
 * them, so a subschema of the root's own resource resolves the same under the definitions as where it was written.
 * What could not move stays: a subschema with an
 * identifier or an anchor of its own, one inside a resource of its own, and one a local pointer reads through
 * (`#/properties/a/properties/b` reads through `a`). A definition the document already has is reused under its own
 * name, and is never replaced by a reference to itself.
 *
 * The larger subschemas are defined first, then what still repeats, inside the new definitions too. A subschema is
 * defined only when that makes the document shorter, so a short one written twice stays inline.
 *
 * A new definition is named by its content: `<hint>-<hash>`, the hint its `title` or `type` and the hash that of its
 * JSON as first written, before anything inside it was defined in turn. The name does not depend on the order or path
 * the subschema was found at, so it stays the same while the subschema's content does, whatever else a catalog adds,
 * removes or reorders; a subschema whose content lists the elements (a container's child union) changes, and its
 * name with it, when an element is added. Two contents whose names would be equal (a hash collision, about one in
 * 36^8) are told apart by a count, in the order the pass defines them.
 */
export function hoistRepeatedSubschemas(document: JSONSchemaObject, target: JSONSchemaTarget): JSONSchemaObject {
	const keyword = definitionsKeyword(target);
	const definitions: Record<string, unknown> = isPlainObject(document[keyword]) ? document[keyword] : {};
	const pinned = pointerPassages(document);
	const occurrences: Occurrence[] = [];

	const visit = (
		node: unknown,
		holder: Occurrence['holder'],
		key: string | number,
		inResource: boolean,
		definition?: string,
		root = false,
	): Occurrence | undefined => {
		if (!isPlainObject(node)) return undefined;
		const own = inResource || (!root && startsResource(node, target));
		const children: Occurrence[] = [];
		const parts: string[] = [];
		let fixed = own;
		for (const name of writtenKeys(node)) {
			if (root && name === keyword) continue;
			const value = node[name];
			if (PLACE_KEYWORDS.has(name) || (name === 'id' && target === 'draft-04')) fixed = true;
			const child = (item: unknown, at: Occurrence['holder'], itemKey: string | number) => {
				const found = visit(item, at, itemKey, own);
				if (found) children.push(found);
				fixed ||= found?.fixed ?? false;
				return found ? found.text : canonicalJSON(item);
			};
			let text: string;
			if (SCHEMA_LIST_KEYWORDS.has(name) && Array.isArray(value)) {
				text = `[${value.map((item, index) => child(item, value, index)).join(',')}]`;
			} else if (SCHEMA_KEYWORDS.has(name)) {
				text = child(value, node, name);
			} else if (SCHEMA_MAP_KEYWORDS.has(name) && isPlainObject(value)) {
				const names = writtenKeys(value);
				text = `{${names.map((entry) => `${JSON.stringify(entry)}:${child(value[entry], value, entry)}`).join(',')}}`;
			} else {
				text = canonicalJSON(value);
			}
			parts.push(`${JSON.stringify(name)}:${text}`);
		}
		const occurrence: Occurrence = {
			node,
			holder,
			key,
			text: `{${parts.join(',')}}`,
			children,
			pinned: pinned.has(node),
			fixed,
			gone: false,
			...(definition === undefined ? {} : { definition }),
		};
		if (!root) occurrences.push(occurrence);
		return occurrence;
	};

	for (const [name, definition] of Object.entries(definitions)) visit(definition, definitions, name, false, name);
	visit(document, document, '', false, undefined, true);

	const groups = new Map<string, Occurrence[]>();
	for (const occurrence of occurrences) {
		if (occurrence.fixed) continue;
		const group = groups.get(occurrence.text);
		if (group) group.push(occurrence);
		else groups.set(occurrence.text, [occurrence]);
	}

	const taken = new Set(Object.keys(definitions));
	const nameFor = (text: string, node: JSONSchemaObject): string => {
		const base = `${nameHint(node)}-${hashText(text).slice(-8)}`;
		let name = base;
		for (let count = 2; taken.has(name); count++) name = `${base}-${count}`;
		taken.add(name);
		return name;
	};
	const remove = (occurrence: Occurrence): void => {
		occurrence.gone = true;
		occurrence.children.forEach(remove);
	};
	const refer = (occurrence: Occurrence, ref: string): void => {
		(occurrence.holder as Record<string | number, unknown>)[occurrence.key] = { $ref: ref };
	};
	const replace = (occurrence: Occurrence, ref: string): void => {
		refer(occurrence, ref);
		remove(occurrence);
	};

	const candidates = [...groups].filter(([, group]) => group.length > 1);
	candidates.sort(([a], [b]) => b.length - a.length || compareText(a, b));
	for (const [text, group] of candidates) {
		const live = group.filter((occurrence) => !occurrence.gone);
		const existing = live.find((occurrence) => occurrence.definition !== undefined)?.definition;
		const movable = live.filter((occurrence) => occurrence.definition === undefined && !occurrence.pinned);
		if (existing !== undefined) {
			const ref = definitionRef(target, existing);
			if (refSize(ref) < text.length) for (const occurrence of movable) replace(occurrence, ref);
			continue;
		}
		const [kept] = movable;
		if (!kept || movable.length < 2) continue;
		const name = nameFor(text, kept.node);
		const ref = definitionRef(target, name);
		const saved = movable.length * (text.length - refSize(ref)) - definitionSize(name, text);
		if (saved <= 0) {
			taken.delete(name);
			continue;
		}
		refer(kept, ref);
		for (const occurrence of movable.slice(1)) replace(occurrence, ref);
		definitions[name] = kept.node;
	}

	if (Object.keys(definitions).length > 0) document[keyword] = definitions;
	return document;
}
