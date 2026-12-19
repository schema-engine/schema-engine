import * as z from 'zod/mini';
import { isZodType } from '../lib/is-zod-type.js';
import type { ComposeExport } from '../lib/export-schema.js';
import { exportedDerivationSchema } from '../lib/exported-derivation-envelope.js';
import { logger } from '../lib/logger.js';
import type { JSONSchemaObject } from '../lib/standard-json-schema.js';
import { declaredInputs } from '../lib/validate-form/derivation-schema.js';
import { zodObjectOf } from '../lib/zod-object-shape.js';
import type { ViewCatalog } from '../recipes/types.js';
import { unbindableReason, valueless, type Bindable } from './bound-props.js';
import { DerivedReferenceSchema } from './reference.js';
import type { AnyDerivationRegistration } from './types.js';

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

const DERIVED_CONTENT_RULE =
	'A form lists derivations in derivations: each has an id, a registered $type and inputs that map each input name to a field path or to { $from: id, path? }, the result of another derivation. A result is read with getDerived; derivations may not read each other in a cycle. A field may write { $from: id, path? } as its defaultValue, and then holds the result until the user edits it; with readOnly: true it always does.';

/**
 * What the JSON Schema export and the authoring text say of derivations, which `@schema-engine/forms/json-schema` reads for
 * an engine that registers one.
 *
 * @remarks
 * Not a member of {@link DerivationSupport}: that is hung on every derivation by `defineDerivation`, so what it holds
 * is bundled by every app that registers one, and the export is the one part of it that needs Zod's converter.
 */
export const derivationExportSupport = {
	/** The catalog with the registered derivations and the rule on `$from`. */
	extendCatalog: (catalog: ViewCatalog, registrations: readonly AnyDerivationRegistration[]): ViewCatalog => ({
		...catalog,
		derivations: registrations.map((registration) => ({
			$type: registration.$type,
			description: registration.metadata.description ?? registration.metadata.name,
			inputs: [...(declaredInputs(registration.input)?.names ?? [])],
		})),
		rules: { ...catalog.rules, derivedContent: DERIVED_CONTENT_RULE },
	}),
	/** The lines the authoring instructions add for derivations. */
	instructions: (catalog: ViewCatalog): { readonly rules: string[]; readonly sections: string[] } => ({
		rules: catalog.rules.derivedContent ? [catalog.rules.derivedContent] : [],
		sections: [
			'## Registered derivations',
			'',
			...(catalog.derivations ?? []).flatMap((derivation) => [
				`### ${derivation.$type}`,
				`- ${derivation.description}`,
				`- Inputs: ${derivation.inputs.join(', ') || '(not declared)'}`,
				'',
			]),
		],
	}),
	exportSchema: exportedDerivationSchema,
	widenExport,
	widenJson,
};
