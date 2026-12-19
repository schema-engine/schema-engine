import * as z from 'zod/mini';
import { safeParseStandardSchema } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { isZodType } from '../lib/is-zod-type.js';
import type { ComposeExport } from '../lib/export-schema.js';
import { logger } from '../lib/logger.js';
import type { JSONSchemaObject } from '../lib/standard-json-schema.js';
import { zodObjectOf } from '../lib/zod-object-shape.js';
import { boundFallbackOf } from '../types/bound-fallback.js';
import { schemaIssuePath } from '../lib/validate-form/schema-issues.js';
import { ELEMENT_CHILDREN_KEY } from '../lib/element-children.js';
import { isPlainObject } from '../lib/is-plain-object.js';
import { codedIssue, type FormValidationIssue } from '../lib/validate-form/issues.js';
import { unbindableIssue } from '../lib/validate-form/unbindable.js';
import { ABSENT, pathText } from './evaluate.js';
import { DerivedReferenceSchema, isDerivedReference, readReferencePath, type DerivedReference } from './reference.js';
import type { DerivationIssue, DerivedResult } from './types.js';

type Validate = StandardSchemaV1['~standard']['validate'];

/** The keys of an element that the engine owns and an element's schema never sees. */
const ENGINE_ELEMENT_KEYS: readonly string[] = ['appearance', ELEMENT_CHILDREN_KEY];

/** What an element renders with: its props with each bound key resolved, and the held result of each. */
export interface BoundRender {
	readonly derived: Readonly<Record<string, DerivedResult>>;
	readonly [prop: string]: unknown;
}

/** On the registration the engine keeps, the keys it lists as `bindable` that its schema cannot take. */
const REFUSED = Symbol('refusedBindableKeys');

/** The registration fields these functions read. */
interface Bindable {
	readonly $type: string;
	readonly schema: StandardSchemaV1;
	readonly bindable?: readonly string[];
	readonly kind?: string;
	readonly containerKind?: string;
	readonly childPaths?: readonly unknown[];
	readonly [REFUSED]?: readonly string[];
}

/**
 * Why a schema cannot take `key` as a bound prop, which is what it makes of an absent value until the derivation has a
 * result. `undefined` for a key it can take.
 *
 * @remarks
 * Only an object Zod schema (or one piped from an object) says which keys it declares and which it requires, so any other
 * schema takes every key. A required key is taken when its schema carries a fallback (`withBoundFallback`).
 */
function unbindableReason(schema: unknown, key: string): 'missing' | 'required' | undefined {
	const shape = zodObjectOf(schema)?._zod.def.shape;
	if (!shape) return undefined;
	if (!Object.hasOwn(shape, key)) return 'missing';
	return shape[key]?._zod.optin || boundFallbackOf(shape[key]) ? undefined : 'required';
}

/** A registration's own functions that read the element: its `value` declaration and its derived rules. */
interface ReadsElement {
	readonly bindable?: readonly string[];
	readonly value?: (config: never) => unknown;
	readonly derivedRules?: (config: never) => unknown;
}

/**
 * The element with a bound key that holds a reference left out, so a registration's own functions never see a reference
 * where they expect a prop.
 */
function withoutReferences<TElement extends object>(element: TElement, keys: readonly string[]): TElement {
	const bound = keys.filter((key) => isDerivedReference((element as Record<string, unknown>)[key]));
	return bound.length
		? (Object.fromEntries(Object.entries(element).filter(([key]) => !bound.includes(key))) as TElement)
		: element;
}

/**
 * The registration an engine that registers derivations keeps for an element that lists `bindable` keys.
 *
 * @remarks
 * A key the schema cannot take ({@link unbindableReason}) is left out of `bindable`, so no part of the engine or a
 * renderer binds it; it is kept aside for {@link widenValidate}, which says why a document cannot bind it.
 *
 * `value` and `derivedRules` are written for the props of their element, not for a reference to one, so they are called with the
 * element without the keys that hold a reference. They read such a key as `undefined`, even where the schema defaults it,
 * and their static types do not say so: a callback that declares the key `| undefined` in its parameter has the compiler
 * hold it to that. A bound key of an input feeds its derived rules never, and its `value` only where a runtime resolves
 * the key (the form state container does, through `DerivedStore.valueSchema`). A registration that has neither, or binds
 * no key, needs no such wrapping.
 */
export function prepareElement<TRegistration extends object>(registration: TRegistration): TRegistration {
	const { bindable: listed, schema } = registration as unknown as Bindable;
	const refused = listed?.filter((key) => unbindableReason(schema, key)) ?? [];
	const bindable = refused.length ? listed?.filter((key) => !refused.includes(key)) : listed;
	const kept = refused.length ? { ...registration, bindable, [REFUSED]: refused } : registration;
	const { value, derivedRules } = kept as ReadsElement;
	if (!bindable?.length || (!value && !derivedRules)) return kept;
	return {
		...kept,
		...(value && { value: (config: never) => value(withoutReferences(config, bindable)) }),
		...(derivedRules && { derivedRules: (config: never) => derivedRules(withoutReferences(config, bindable)) }),
	};
}

/** Whether the element a registration describes holds no value of its own, so no default: it is static, or it holds others. */
const valueless = ({ kind, containerKind, childPaths }: Bindable): 'static' | 'container' | undefined => {
	if (kind !== 'input') return 'static';
	return containerKind || childPaths ? 'container' : undefined;
};

/** Whether a `defaultValue` is written as a reference: a record with a key that starts with `$`. */
const looksReferenced = (value: unknown): boolean =>
	isPlainObject(value) && Object.keys(value).some((key) => key.startsWith('$'));

/** What a document's `defaultValue` binds: nothing for a literal, else the key to leave out of the schema and why it is refused. */
function boundDefault(registration: Bindable, value: unknown): { readonly issues: FormValidationIssue[] } | undefined {
	if (!looksReferenced(value)) return undefined;
	if (!isDerivedReference(value)) {
		return {
			issues: [
				codedIssue(
					['defaultValue'],
					'A `defaultValue` with a key that starts with `$` is read as a derivation reference, and this is not one: write `{ $from, path? }`.',
					'forms/malformed-reference',
					{ type: registration.$type, key: 'defaultValue' },
				),
			],
		};
	}
	const reason = valueless(registration) ?? unbindableReason(registration.schema, 'defaultValue');
	return { issues: reason ? [unbindableIssue(registration.$type, 'defaultValue', reason)] : [] };
}

/**
 * The `validate` of an element's schema, widened so that each bindable key may hold a reference instead of a literal, as
 * may the `defaultValue` of a field.
 *
 * @remarks
 * A key that holds a reference is left out of what the original schema sees, so a literal's own rules never run on it and
 * the schema's own default applies, or the fallback of a required key stands in; the reference is put back in its place in the output, which is what the normalized
 * element carries. Any other key still goes through the schema untouched, so a reference at a key that is not bindable
 * fails the element's schema there. A literal that is itself shaped like a reference (`$from` as its only key) is read as one.
 *
 * A reference at a key the element lists but its schema cannot take is refused at that key with the reason, in place of
 * what the schema would say there.
 */
export function widenValidate(registration: Bindable, validate: Validate): Validate {
	const { $type, schema, bindable = [], [REFUSED]: refused = [] } = registration;
	const shape = zodObjectOf(schema)?._zod.def.shape;
	return (value, options) => {
		if (typeof value !== 'object' || value === null) return validate(value, options);
		const record = value as Record<string, unknown>;
		const referenced = (key: string) => Object.hasOwn(record, key) && isDerivedReference(record[key]);
		const fallback = boundDefault(registration, record.defaultValue);
		const bound = bindable.filter(referenced);
		const untaken = refused.filter(referenced);
		const issues = [...untaken.flatMap((key) => unbindableIssues($type, schema, key)), ...(fallback?.issues ?? [])];
		if (fallback && fallback.issues.length === 0) bound.push('defaultValue');
		if (bound.length === 0 && issues.length === 0) return validate(value, options);
		const left: readonly PropertyKey[] = [
			...bound,
			...untaken,
			...(fallback?.issues.length ? ['defaultValue'] : []),
		];
		const stand = bound.flatMap((key): Array<[string, unknown]> => {
			const fallback = boundFallbackOf(shape?.[key]);
			return fallback ? [[key, fallback.value]] : [];
		});
		const rest = {
			...Object.fromEntries(Object.entries(record).filter(([key]) => !left.includes(key))),
			...Object.fromEntries(stand),
		};
		const restore = (result: StandardSchemaV1.Result<unknown>): StandardSchemaV1.Result<unknown> => {
			if (issues.length) {
				const others = result.issues?.filter((issue) => !left.includes(schemaIssuePath(issue.path)[0]!)) ?? [];
				return { issues: [...issues, ...others] };
			}
			return result.issues
				? result
				: {
						value: {
							...(result.value as Record<string, unknown>),
							...Object.fromEntries(bound.map((key) => [key, record[key]])),
						},
					};
		};
		const result = validate(rest, options);
		return result instanceof Promise ? result.then(restore) : restore(result);
	};
}

/** The `forms/unbindable-key` issue of a document that binds `key`, and none for a key the schema can take. */
function unbindableIssues($type: string, schema: unknown, key: string): FormValidationIssue[] {
	const reason = unbindableReason(schema, key);
	return reason ? [unbindableIssue($type, key, reason)] : [];
}

/** Whether an object schema says what its `defaultValue` is, past the wrappers that make it optional, so a reference is not among what it takes. */
function typesDefault(schema: z.ZodMiniType | undefined): boolean {
	let def = schema?._zod.def as { type: string; innerType?: z.ZodMiniType } | undefined;
	while (def?.innerType) def = def.innerType._zod.def as typeof def;
	return def !== undefined && def.type !== 'any' && def.type !== 'unknown';
}

function widenObject(keys: readonly string[], schema: z.ZodMiniType, holdsDefault: boolean): z.ZodMiniType {
	if (!isZodType(schema)) return schema;
	const def = schema._zod.def;
	if (def.type === 'pipe') {
		const { in: input } = def as unknown as { in: z.ZodMiniType };
		const widened = widenObject(keys, input, holdsDefault);
		return widened === input
			? schema
			: (z.clone(schema, { ...def, in: widened } as never, { parent: true }) as z.ZodMiniType);
	}
	const object = zodObjectOf(schema);
	if (!object) return schema;
	const { shape } = object._zod.def;
	const typed =
		holdsDefault &&
		!unbindableReason(schema, 'defaultValue') &&
		typesDefault(shape.defaultValue as z.ZodMiniType | undefined);
	const listed = [...keys, ...(typed ? ['defaultValue'] : [])].filter((key) => Object.hasOwn(shape, key));
	if (listed.length === 0) return schema;
	const widened = Object.fromEntries(
		listed.map((key) => {
			const own = shape[key] as z.ZodMiniType;
			const either = z.union([own, DerivedReferenceSchema]);
			return [key, own._zod.optin ? z.optional(either) : either];
		}),
	);
	return z.clone(object, { ...object._zod.def, shape: { ...shape, ...widened } }, { parent: true });
}

/**
 * The schema the JSON Schema export lists an element by, with each bindable key, and the `defaultValue` a field's schema
 * types and may leave out, widened to `anyOf` its own schema and a reference.
 *
 * @remarks An object Zod schema is cloned with the keys widened, and a pipe is cloned with its input widened. Any other schema,
 * and one with no key to widen, is returned as it is.
 */
export function widenExport(registration: Bindable): z.ZodMiniType {
	return widenObject(registration.bindable ?? [], registration.schema as z.ZodMiniType, !valueless(registration));
}

/** The keys of a JSON Schema that say nothing of what a value may be. */
const ANNOTATIONS: readonly string[] = ['title', 'description', 'default', 'examples', '$comment'];

/** The warnings of keys a library's JSON Schema does not list, so each is logged once. */
const warnedUnlisted = new Set<string>();

/**
 * What the JSON Schema export adds to the schema a non-Zod library wrote for an element: each bindable key, and the
 * `defaultValue` a field's schema types and does not require, is `anyOf` what the library wrote for it and a reference.
 *
 * @remarks
 * The keys are looked up in the `properties` of the object the library wrote, which is where every library that writes
 * an object puts them. A key that is not there is logged once for the element's `$type` and left as the library wrote it.
 */
export function widenJson(registration: Bindable): ComposeExport {
	const { $type: type, bindable: keys = [] } = registration;
	return (own, { io, target }) => {
		const properties = (own.properties ?? {}) as Record<string, JSONSchemaObject>;
		const typed =
			!valueless(registration) &&
			!(own.required as readonly string[] | undefined)?.includes('defaultValue') &&
			Object.keys(properties.defaultValue ?? {}).some((key) => !ANNOTATIONS.includes(key));
		if (keys.length === 0 && !typed) return own;
		const { $schema: _dialect, ...reference } = z.toJSONSchema(DerivedReferenceSchema, {
			target,
			io,
		}) as JSONSchemaObject;
		const missing = keys.filter((key) => !Object.hasOwn(properties, key));
		if (missing.length > 0) {
			const message = `The JSON Schema of element '${type}' does not list the bindable key ${missing.map((key) => `'${key}'`).join(', ')} under its properties, so the export cannot say it accepts a reference there.`;
			if (!warnedUnlisted.has(message)) {
				warnedUnlisted.add(message);
				logger.warn(message);
			}
		}
		return {
			...own,
			properties: {
				...properties,
				...Object.fromEntries(
					[...keys.filter((key) => !missing.includes(key)), ...(typed ? ['defaultValue'] : [])].map((key) => [
						key,
						{ anyOf: [properties[key], reference] },
					]),
				),
			},
		};
	};
}

/** The check of one value against the schema of one prop of an element, which reads the prop's schema where it can. */
export type PropCheck = (
	value: unknown,
) =>
	| { readonly ok: true; readonly value: unknown }
	| { readonly ok: false; readonly paths: string[]; readonly reason?: 'unchecked' };

/**
 * How one prop of an element is checked: by its own schema for an object Zod schema, and by the whole schema over the
 * element's other props for any other.
 *
 * @remarks
 * A Standard Schema says nothing of its keys, so the whole schema is the only check it offers. That reads the element as
 * rendered, which is its schema's output, so it needs a schema that accepts its own output. An issue at the key, or at
 * the root of the element, is the destination's. An issue at any other key (a sibling that is not valid input again, such
 * as a `transform`) says nothing of the candidate, and the engine has no authored input to put in its place, so the value is
 * refused with the reason `unchecked`: a value no schema has accepted is never `ready`.
 */
function propCheck(registration: Bindable, config: Readonly<Record<string, unknown>>, key: string): PropCheck {
	const { schema } = registration;
	const shape = zodObjectOf(schema)?._zod.def.shape;
	const own = shape && Object.hasOwn(shape, key) ? (shape[key] as StandardSchemaV1) : undefined;
	if (own) {
		const fallback = boundFallbackOf(own);
		return (value) => {
			const parsed = safeParseStandardSchema(own, value === undefined && fallback ? fallback.value : value);
			return parsed.success
				? { ok: true, value: parsed.data }
				: { ok: false, paths: parsed.error.issues.map((issue) => pathText(issue.path)) };
		};
	}
	const others = Object.fromEntries(
		Object.entries(config).filter(
			([name]) => !ENGINE_ELEMENT_KEYS.includes(name) && !isDerivedReference(config[name]),
		),
	);
	return (value) => {
		const parsed = safeParseStandardSchema(schema, { ...others, ...(value === undefined ? {} : { [key]: value }) });
		if (parsed.success) return { ok: true, value: (parsed.data as Record<string, unknown>)[key] };
		const mine = parsed.error.issues.flatMap((issue) => {
			const path = issue.path ?? [];
			return path.length === 0 || pathText(path.slice(0, 1)) === key ? [pathText(path.slice(1))] : [];
		});
		return mine.length === 0 ? { ok: false, paths: [], reason: 'unchecked' } : { ok: false, paths: mine };
	};
}

/** What the destination makes of one result: the prop `render` gets, and the result it is told. */
export interface Destination {
	readonly prop: unknown;
	readonly result: DerivedResult;
	/** Whether the prop is a value of the result, which the key's schema accepted. */
	readonly accepted?: true;
}

/** An issue of a bound key: the derivation it reads, the key, and where inside the value the key's schema refused it. */
const boundIssue = (
	type: 'pathMissing' | 'outputMismatch',
	derivation: string,
	params: Readonly<Record<string, unknown>>,
): DerivationIssue => ({ type, source: 'derivation', params: { derivation, ...params } });

/**
 * The prop and the result one bound key of one element gets from the result of the derivation it names.
 *
 * @remarks
 * The result is the derivation's own for this element: `path` has picked the member, and the value has passed the key's own
 * schema, so one shared result can fail one element and not another. A `ready` result whose `path` names no member is an
 * `error` (`pathMissing`), never `ready`. A value the key's schema refuses is an `error` (`outputMismatch`, at the paths
 * inside the value) and the prop is what the schema makes of an absent one. Until there is a value, the prop is that too.
 */
export function destination(
	check: PropCheck,
	key: string,
	reference: DerivedReference,
	upstream: DerivedResult | undefined,
): Destination {
	const absent = check(undefined);
	const fallback = absent.ok ? absent.value : undefined;
	const result = upstream ?? ABSENT;
	if (result.status === 'idle') return { prop: fallback, result };
	let member: unknown = result.value;
	if (reference.path !== undefined) {
		const read = readReferencePath(result.value, reference.path);
		if (!read.found) {
			if (result.status !== 'ready') return { prop: fallback, result: { ...result, value: undefined } };
			const issue = boundIssue('pathMissing', reference.$from, { path: reference.path });
			return { prop: fallback, result: { status: 'error', value: undefined, issues: [issue] } };
		}
		member = read.value;
	}
	if (member === undefined) return { prop: fallback, result: { ...result, value: undefined } as DerivedResult };
	const checked = check(member);
	if (checked.ok) {
		return { prop: checked.value, result: { ...result, value: checked.value } as DerivedResult, accepted: true };
	}
	const issues = checked.reason
		? [boundIssue('outputMismatch', reference.$from, { key, reason: checked.reason })]
		: checked.paths.map((path) => boundIssue('outputMismatch', reference.$from, { path, key }));
	return { prop: fallback, result: { status: 'error', value: undefined, issues } };
}

interface Bound {
	readonly upstream: readonly (DerivedResult | undefined)[];
	readonly render: BoundRender;
	/** The last prop of each key that was a value of its result, while the result has one. */
	readonly accepted: Readonly<Record<string, unknown>>;
}

const bound = new WeakMap<object, WeakMap<object, Bound>>();

/**
 * The props an element renders with, for the results of the derivations its bound keys name: each bound key replaced by what
 * its schema makes of the result, and `derived` holding the result each got.
 *
 * @remarks
 * While a result is `pending` or an `error` and what it holds is not a value the key's schema accepts, the prop is the last
 * one that was, so a list an answer cannot replace stays the list. It is forgotten when the result is `ready` or `idle`
 * without one, or holds no value at all.
 *
 * The same object comes back while no result it reads has changed, which a `useSyncExternalStore` snapshot needs. It is held
 * for each element and each `read`, so the reader must be the same function on each call, as `runtime.getDerived` is, and
 * an element read through another runtime in between does not replace it. A key the document wrote as a literal is left as
 * it is and has no entry in `derived`.
 */
export function bindProps(
	registration: Bindable,
	config: Readonly<Record<string, unknown>>,
	read: (id: string) => DerivedResult | undefined,
): BoundRender {
	const references = (registration.bindable ?? []).flatMap((key): Array<[string, DerivedReference]> => {
		const value = config[key];
		return isDerivedReference(value) ? [[key, value]] : [];
	});
	const upstream = references.map(([, reference]) => read(reference.$from));
	const held = bound.get(config)?.get(read);
	if (
		held &&
		held.upstream.length === upstream.length &&
		held.upstream.every((result, index) => result === upstream[index])
	) {
		return held.render;
	}
	const props: Record<string, unknown> = { ...config };
	const derived: Record<string, DerivedResult> = {};
	const accepted: Record<string, unknown> = {};
	references.forEach(([key, reference], index) => {
		const resolved = destination(propCheck(registration, config, key), key, reference, upstream[index]);
		const { status } = resolved.result;
		const keeps =
			(status === 'pending' || status === 'error') &&
			(upstream[index] as { readonly value?: unknown }).value !== undefined;
		const last = resolved.accepted ? resolved.prop : keeps ? held?.accepted[key] : undefined;
		if (last !== undefined) accepted[key] = last;
		props[key] = last ?? resolved.prop;
		derived[key] = resolved.result;
	});
	const render: BoundRender = { ...props, derived };
	const byReader = bound.get(config) ?? new WeakMap<object, Bound>();
	byReader.set(read, { upstream, render, accepted });
	bound.set(config, byReader);
	return render;
}
