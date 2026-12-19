import type { SubmissionSchemaConfig } from '../engine/submission-schema.js';
import type { DerivationRegistry, ElementRegistry } from '../registries/index.js';
import type { FormValues } from '../runtime/types.js';
import { buildSubmissionShape, type ObjectShape, type SubmissionShape } from './submission-shape.js';
import type { JSONSchemaObject } from './standard-json-schema.js';
import { valueJsonSchema, valueSchemaOf } from './value-json-schema.js';
import { isDerivedReference } from '../derivations/reference.js';
import { isSameChoice } from '../default-elements/choice-rule.js';

/**
 * What {@link formDataValues} reads of an engine: its element registrations, whose `value` each field declares, and
 * the derivations a field's options may be bound to.
 */
export interface FormDataValuesSource {
	readonly elements: ElementRegistry;
	readonly derivations?: Pick<DerivationRegistry, 'get'>;
}

/** The derivations a form lists, which a bound `options` is one of. */
interface FormDataValuesConfig extends SubmissionSchemaConfig {
	readonly derivations?: readonly { readonly id: string; readonly $type: string }[];
}

/** What a text sent for a field should have been, when it is not one. */
export type FormDataExpected = 'text' | 'number' | 'on' | 'option' | 'one value' | 'row index';

/**
 * An entry of a native post that is not the value its field declares, in the shape `setServerErrors` takes.
 *
 * @remarks `valueMismatch` is the type a field's own value check reports, so the form's formatter words both alike.
 */
export interface FormDataIssue {
	readonly type: 'valueMismatch';
	readonly params: { readonly expected: FormDataExpected };
}

/**
 * The values of a native post, or the values that decoded and an issue for each field whose entries did not.
 *
 * @remarks A field with an issue has no key in `values`.
 */
export type FormDataValuesResult =
	| { readonly success: true; readonly values: FormValues }
	| {
			readonly success: false;
			readonly values: FormValues;
			readonly issues: Readonly<Record<string, readonly FormDataIssue[]>>;
	  };

type Entry = string | Blob;
type Scalar = string | number | boolean | null;

/** How the entries of one field become its declared value, read from the JSON Schema of that value. */
type Wire =
	| { readonly kind: 'boolean' }
	| { readonly kind: 'number'; readonly texts?: readonly string[] }
	| { readonly kind: 'text' }
	| { readonly kind: 'options'; readonly values: readonly Scalar[] }
	| { readonly kind: 'list'; readonly item: Wire }
	| { readonly kind: 'entry' };

const ENTRY: Wire = { kind: 'entry' };

/** Bounds the number of unposted rows the decoder may allocate across one post. */
const MAX_MISSING_ROWS = 1_000;
const ROW_INDEX = /^(0|[1-9]\d*)$/;

/** The decimal text `String(number)` writes, and nothing else `Number` would also read (`0x10`, `' '`). */
const NUMBER_TEXT = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;

const isScalar = (value: unknown): value is Scalar =>
	value === null || ['string', 'number', 'boolean'].includes(typeof value);

function wireOfType(type: unknown, json: JSONSchemaObject): Wire {
	const types = Array.isArray(type) ? type.filter((name) => name !== 'null') : [type];
	if (types.includes('string')) return { kind: 'text' };
	if (types.includes('number') || types.includes('integer')) return { kind: 'number' };
	if (types.includes('boolean')) return { kind: 'boolean' };
	if (types.includes('array')) return { kind: 'list', item: wireOf(json.items) };
	return ENTRY;
}

/**
 * The wire of a value's JSON Schema: its `const` or `enum`, else its `type`, else what the members of an `anyOf` or a
 * `oneOf` share.
 *
 * @remarks
 * A union of only options is the options of all its members. Any other union takes the loosest member: text, then a
 * number, then a boolean. A schema that says none of these (a `File`, a `Date`, a custom type) keeps the entry as it
 * was sent.
 */
function wireOf(json: unknown): Wire {
	if (typeof json !== 'object' || json === null) return ENTRY;
	const schema = json as JSONSchemaObject;
	if ('const' in schema && isScalar(schema.const)) return { kind: 'options', values: [schema.const] };
	if (Array.isArray(schema.enum)) return { kind: 'options', values: schema.enum.filter(isScalar) };
	if ('type' in schema) return wireOfType(schema.type, schema);
	const members: unknown = schema.anyOf ?? schema.oneOf;
	if (!Array.isArray(members)) return ENTRY;
	const wires = members.map(wireOf);
	if (wires.length > 0 && wires.every((wire) => wire.kind === 'options')) {
		return { kind: 'options', values: wires.flatMap((wire) => (wire.kind === 'options' ? wire.values : [])) };
	}
	for (const kind of ['text', 'number', 'boolean'] as const) {
		const found = wires.find((wire) => wire.kind === kind);
		if (found) return found;
	}
	return wires.find((wire) => wire.kind === 'list') ?? ENTRY;
}

/** The schemas a JSON Schema stands for: the members of its `anyOf` or `oneOf`, however deep, else itself. */
function branches(json: unknown): JSONSchemaObject[] {
	if (typeof json !== 'object' || json === null) return [];
	const schema = json as JSONSchemaObject;
	const members: unknown = schema.anyOf ?? schema.oneOf;
	return Array.isArray(members) ? members.flatMap(branches) : [schema];
}

/** The schemas of an array's items: those of a tuple and of the rest. */
const itemsOf = (schema: JSONSchemaObject): unknown[] => [schema.prefixItems, schema.items].flat();

/** The schemas of the member `segment` names: an own property, or an item at an index. */
function memberOf(schema: JSONSchemaObject, segment: string): unknown[] {
	const properties = schema.properties as Record<string, unknown> | undefined;
	if (properties && Object.hasOwn(properties, segment)) return [properties[segment]];
	if (!ROW_INDEX.test(segment)) return [];
	return [(schema.prefixItems as unknown[] | undefined)?.[Number(segment)] ?? schema.items];
}

/**
 * The wire of the option values a derivation answers for a bound `options`, from the JSON Schema of its `output`, or
 * `undefined` where that says nothing that changes how a text is read.
 *
 * @remarks
 * The value schema of a bound field cannot name the list, so it says text or a number, and a number option posts as text.
 * A derivation whose `output` says what kind the `value` of its options is (at the `path` of the reference, through the
 * items of the list) says what the post carries. Only the kind is read: whether a value is one of the options is for the
 * check against the list. A text the `output` names beside numbers stays text, and any text does.
 */
function boundOptionWire(
	element: object,
	source: FormDataValuesSource,
	config: FormDataValuesConfig,
): Wire | undefined {
	const { options } = element as { readonly options?: unknown };
	if (!isDerivedReference(options) || !source.derivations) return undefined;
	const entry = config.derivations?.find((derivation) => derivation.id === options.$from);
	const output = entry && source.derivations.get(entry.$type)?.output;
	if (!output) return undefined;
	let found: JSONSchemaObject[];
	try {
		found = branches(valueJsonSchema(output, 'output', { target: 'draft-2020-12' }));
	} catch {
		return undefined;
	}
	for (const segment of options.path ? options.path.split('.') : []) {
		found = found.flatMap((schema) => memberOf(schema, segment).flatMap(branches));
	}
	const values = found
		.flatMap((list) => itemsOf(list).flatMap(branches))
		.flatMap((option) => memberOf(option, 'value').flatMap(branches));
	const named = values.flatMap((schema) => ('const' in schema ? [schema.const] : ((schema.enum as unknown[]) ?? [])));
	const types = values.flatMap((schema) => ('const' in schema || schema.enum ? [] : [schema.type].flat()));
	const numbers =
		types.includes('number') || types.includes('integer') || named.some((value) => typeof value === 'number');
	if (!numbers || types.includes('string')) return undefined;
	const texts = named.filter((value) => typeof value === 'string');
	return { kind: 'number', ...(texts.length > 0 && { texts }) };
}

/** The wire of a field, from its registration's value schema; an entry as it was sent when that has no JSON Schema. */
function wireOfElement(element: object, source: FormDataValuesSource, config: FormDataValuesConfig): Wire | undefined {
	const schema = valueSchemaOf(element, source.elements);
	if (schema === undefined) return undefined;
	try {
		const wire = wireOf(valueJsonSchema(schema, 'input', { target: 'draft-2020-12' }));
		const option =
			wire.kind === 'text' || wire.kind === 'list' ? boundOptionWire(element, source, config) : undefined;
		if (option === undefined) return wire;
		return wire.kind === 'list' ? { kind: 'list', item: option } : option;
	} catch {
		return ENTRY;
	}
}

type Decoded = { readonly value: unknown } | { readonly expected: FormDataExpected };

/** One entry as the value a scalar wire declares. */
function decodeOne(wire: Wire, entry: Entry): Decoded {
	if (wire.kind === 'entry') return { value: entry };
	if (typeof entry !== 'string') return { expected: wire.kind === 'number' ? 'number' : 'text' };
	switch (wire.kind) {
		case 'text':
			return { value: entry };
		case 'boolean':
			return entry === 'on' ? { value: true } : { expected: 'on' };
		case 'number':
			if (entry === '') return { value: '' };
			const number = Number(entry);
			const numeric = NUMBER_TEXT.test(entry) && Number.isFinite(number);
			if (wire.texts && (!numeric || wire.texts.includes(entry))) return { value: entry };
			return numeric ? { value: number } : { expected: 'number' };
		case 'options': {
			if (entry === '') return { value: '' };
			const option = wire.values.find((value) => isSameChoice(value, entry));
			return option === undefined ? { expected: 'option' } : { value: option };
		}
		case 'list':
			return { expected: 'one value' };
	}
}

/**
 * The value of a native post for a submission's fields: the inverse of `formDataEntries`, for the form `config`.
 *
 * @remarks
 * Each field's entries become the value its element declares, read from the JSON Schema of its registration's
 * `value`: a dotted name nests (`address.street`), an indexed name is a row of a list of records (`contacts.0.email`),
 * a repeated name is a list of values, `on` is a boolean's `true` and its missing name `false`, the text of a number
 * is a number, and the text of an option is that option's value, so a number option stays a number. An empty text
 * stays `''`, the value an optional field holds when it is empty. A value schema with no JSON Schema of those kinds
 * (a drop zone's files, a custom type) receives its entries as they were sent: one entry, or a list for a list.
 *
 * A field whose `options` are bound to a derivation has no list to read, so its value is text or a number; the `engine`
 * and the `config`'s `derivations` say which, when the derivation's `output` declares the `value` of its options (a number
 * stays a number). Whether the value is one of the options is for the check against the list the derivation answers.
 *
 * A text that cannot be its field's value (`age=abc`, `newsletter=yes`, a text that is no option, two entries for a
 * field of one value, a file for text) is an issue at that field's path, and the field has no key in `values`. The
 * check stops at the kind of value: whether the value passes the field's rules is for `validateFormValues` and the
 * engine's `submissionSchema`, which take the decoded values as they take the values of `onSubmit`.
 *
 * What `formDataEntries` cannot write cannot come back. A missing name, which is what it writes for `undefined`,
 * `null`, an empty list or object and `false`, leaves its key out, except that a boolean reads it as `false`. A row
 * of records whose fields all sent nothing is an empty record if a later row sent something, and absent otherwise.
 * Names no field of `config` declares are ignored, as the submission schema drops them, and the config's `payload`
 * keys take the config's values, not the posted ones. A post may leave up to 1,000 gaps across its indexed lists.
 * A list that exceeds the remaining gap budget has a `row index` issue at its path.
 *
 * @example
 * ```ts
 * const decoded = formDataValues(engine, config, await request.formData());
 * if (!decoded.success) return renderAgain(decoded.values, decoded.issues);
 * const result = await engine.submissionSchema(config)['~standard'].validate(decoded.values);
 * ```
 */
export function formDataValues(
	engine: FormDataValuesSource,
	config: FormDataValuesConfig,
	formData: FormData | Iterable<readonly [string, Entry]>,
): FormDataValuesResult {
	const entries = new Map<string, Entry[]>();
	const add = (entry: Entry, name: string): void => {
		const list = entries.get(name);
		if (list) list.push(entry);
		else entries.set(name, [entry]);
	};
	if (formData instanceof FormData) formData.forEach(add);
	else for (const [name, entry] of formData) add(entry, name);
	const shape = buildSubmissionShape(config.steps);
	const wires = new WeakMap<object, Wire | undefined>();
	const wireFor = (element: object): Wire | undefined => {
		if (!wires.has(element)) wires.set(element, wireOfElement(element, engine, config));
		return wires.get(element);
	};
	const issues = new Map<string, FormDataIssue[]>();
	const report = (name: string, expected: FormDataExpected): undefined => {
		issues.set(name, [{ type: 'valueMismatch', params: { expected } }]);
		return undefined;
	};
	const rows = postedRows(shape, entries.keys(), wireFor);
	let missingRows = MAX_MISSING_ROWS;

	const leaf = (wire: Wire, name: string): unknown => {
		const sent = entries.get(name) ?? [];
		if (wire.kind === 'boolean' && sent.length === 0) return false;
		if (sent.length === 0) return undefined;
		if (wire.kind === 'list') {
			const items = sent.map((entry) => decodeOne(wire.item, entry));
			const refused = items.find((item) => 'expected' in item);
			if (refused && 'expected' in refused) return report(name, refused.expected);
			return items.map((item) => ('value' in item ? item.value : undefined));
		}
		if (sent.length > 1) return report(name, 'one value');
		const [entry] = sent;
		const decoded = decodeOne(wire, entry as Entry);
		return 'value' in decoded ? decoded.value : report(name, decoded.expected);
	};

	const node = (shape: SubmissionShape, name: string): unknown => {
		if (shape.kind === 'object') return object(shape, `${name}.`);
		if (shape.kind === 'field') {
			const wire = wireFor(shape.element);
			return wire === undefined ? undefined : leaf(wire, name);
		}
		const { row } = shape;
		if (row.kind === 'field') {
			const wire = wireFor(row.element);
			if (wire === undefined) return undefined;
			if (wire.kind !== 'list') return leaf({ kind: 'list', item: wire }, name);
		}
		const indexes = rows.get(name);
		if (!indexes) return undefined;
		let last = 0;
		for (const index of indexes) last = Math.max(last, index);
		const gaps = last + 1 - indexes.size;
		if (!Number.isSafeInteger(last + 1) || gaps > missingRows) return report(name, 'row index');
		missingRows -= gaps;
		const values: unknown[] = Array.from({ length: last + 1 }, () => (row.kind === 'object' ? {} : undefined));
		for (const index of indexes) {
			const value = node(row, `${name}.${index}`);
			if (value !== undefined) values[index] = value;
		}
		return values;
	};

	const object = (shape: ObjectShape, prefix: string): Record<string, unknown> | undefined => {
		const value: Record<string, unknown> = {};
		for (const [key, child] of Object.entries(shape.fields)) {
			const decoded = node(child, `${prefix}${key}`);
			if (decoded !== undefined) value[key] = decoded;
		}
		return Object.keys(value).length > 0 ? value : undefined;
	};

	const values: Record<string, unknown> = {
		...object(shape, ''),
		...config.payload,
	};
	return issues.size > 0 ? { success: false, values, issues: Object.fromEntries(issues) } : { success: true, values };
}

/** Records a row only when the posted name ends at a field its shape declares. */
function postedRows(
	root: ObjectShape,
	names: Iterable<string>,
	wireFor: (element: object) => Wire | undefined,
): Map<string, Set<number>> {
	const rows = new Map<string, Set<number>>();
	for (const name of names) {
		const parts = name.split('.');
		const indexes: Array<readonly [string, number]> = [];
		let shape: SubmissionShape | undefined = root;
		let offset = 0;
		while (shape !== undefined) {
			if (shape.kind === 'field') break;
			if (shape.kind === 'object') {
				const part = parts[offset++];
				shape = part === undefined ? undefined : shape.fields[part];
				continue;
			}
			const { row } = shape;
			if (row.kind === 'field' && wireFor(row.element)?.kind !== 'list') {
				shape = row;
				break;
			}
			const part = parts[offset];
			if (part === undefined || !ROW_INDEX.test(part)) {
				shape = undefined;
				break;
			}
			indexes.push([parts.slice(0, offset).join('.'), Number(part)]);
			offset++;
			shape = row;
		}
		if (offset !== parts.length || shape?.kind !== 'field' || wireFor(shape.element) === undefined) continue;
		for (const [path, index] of indexes) {
			const found = rows.get(path);
			if (found) found.add(index);
			else rows.set(path, new Set([index]));
		}
	}
	return rows;
}
