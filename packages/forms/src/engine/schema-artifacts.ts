import * as z from 'zod/mini';
import type { StandardJSONSchemaV1 } from '@standard-schema/spec';
import type { JSONSchemaTarget } from '@schema-engine/registry';
import { assertJSONSchemaTarget } from '@schema-engine/registry/json-schema';
import { ComponentType } from './component-type.js';
import { composeCollectionChildSlots, composeDocumentChildSlots, type ChildSlotOwner } from './child-slots.js';
import { SchemaMetadataCatalog } from './schema-metadata-catalog.js';
import { hoistRepeatedSubschemas } from '../lib/hoist-repeated-subschemas.js';
import { isZodType } from '../lib/is-zod-type.js';
import {
	defaultCollectionURI,
	generateZodJSONSchemaCollection,
	generateZodJSONSchemaDocument,
} from '../lib/zod-json-schema.js';
import {
	createStandardJSONSchema,
	createStandardJSONSchemaRecord,
	type JSONSchemaObject,
} from '../lib/standard-json-schema.js';

/**
 * Metadata for form engine JSON Schema generation.
 * Used across all component types (elements, recipes, and actions).
 */
export interface FormEngineSchemaMetadata {
	id?: string;
	title?: string;
	description?: string;
	/** The kind of registration the entry is; absent for a {@link SharedExportSchema}, which is none. */
	componentType?: ComponentType;
	category?: string;
	examples?: unknown[];
}

/**
 * Metadata registry used by the schema artifact layer.
 */
export type FormEngineSchemaMetadataRegistry = ReturnType<typeof z.registry<FormEngineSchemaMetadata>>;

/**
 * Bundles the validator and metadata registry used for schema generation.
 * The engine depends on this abstraction instead of hard-coding JSON Schema
 * conversion details into runtime methods.
 */
export interface FormEngineSchemaArtifacts {
	metadataCatalog: SchemaMetadataCatalog;
	metadataRegistry: FormEngineSchemaMetadataRegistry;
	/**
	 * The schemas the JSON Schema export lists in place of a registration's own, by catalog id.
	 *
	 * @remarks
	 * An element's or recipe's export schema is closed over the appearance axes it declares. The
	 * catalog keeps the registration's validator schema, so this holds the export's alone.
	 */
	exportSchemas: ReadonlyMap<string, z.ZodMiniType>;
	jsonSchema: FormEngineJSONSchemaSerializer;
}

type ZodSchemaWithRegister = z.ZodMiniType & {
	register: (registry: FormEngineSchemaMetadataRegistry, metadata: FormEngineSchemaMetadata) => void;
};

/** A schema the JSON Schema export defines once and refers to by its id, though it is no registration of the catalog. */
export interface SharedExportSchema {
	readonly schema: z.ZodMiniType;
	readonly metadata: FormEngineSchemaMetadata & { readonly id: string };
}

/**
 * Bridge catalog metadata into a Zod registry for JSON Schema generation.
 *
 * @remarks
 * An entry with an export schema is registered by that schema rather than the catalog's, so the
 * export refers to it by the entry's id.
 */
export function createZodRegistryFromCatalog(
	catalog: SchemaMetadataCatalog,
	exportSchemas: ReadonlyMap<string, z.ZodMiniType> = new Map(),
): FormEngineSchemaMetadataRegistry {
	const registry = z.registry<FormEngineSchemaMetadata>();

	for (const { schema: catalogSchema, entry } of catalog.getRegisteredSchemas()) {
		const schema = exportSchemas.get(entry.id) ?? catalogSchema;
		const meta: FormEngineSchemaMetadata = {
			id: entry.id,
			title: entry.title,
			description: entry.description,
			componentType: entry.componentType,
			category: entry.category,
		};

		if (!isZodType(schema)) {
			continue;
		}

		const zodSchema = schema as ZodSchemaWithRegister;
		if (typeof zodSchema.register === 'function') {
			zodSchema.register(registry, meta);
		} else {
			registry.add(zodSchema, meta);
		}
	}

	return registry;
}

/**
 * Serializer contract used by the engine for emitted JSON Schema artifacts.
 * Exposes collections and per-configuration input/output converters.
 */
export interface FormEngineJSONSchemaSerializer {
	generateCollection: (options?: {
		target?: JSONSchemaTarget;
		uri?: (id: string) => string;
		io?: 'input' | 'output';
	}) => JSONSchemaObject;
	generateFormConfig: (options?: {
		target?: JSONSchemaTarget;
		io?: 'input' | 'output';
		hoist?: FormConfigSchemaHoist;
	}) => JSONSchemaObject;
	generateActionConfig: (
		actionType: string,
		options?: { target?: JSONSchemaTarget; io?: 'input' | 'output' },
	) => JSONSchemaObject | undefined;
	formConfigStandardSchema: StandardJSONSchemaV1;
	actionConfigStandardSchemas: Record<string, StandardJSONSchemaV1>;
}

/**
 * What the form config JSON Schema export defines once beyond the named shared definitions.
 *
 * @remarks
 * `'repeated'` defines every subschema the document would write more than once, when that makes it shorter, under a
 * name of its content (`<hint>-<hash>`). The document accepts exactly what it does without it, but a tool that reads
 * it by path follows a `$ref` almost everywhere, so it is opt-in.
 */
export type FormConfigSchemaHoist = 'repeated';

const VENDOR = '@schema-engine/forms';
const FORM_CONFIG_SCHEMA_ID = 'form-config-schema';

/** The schemas the JSON Schema export lists the actions by, keyed by `$type`. */
export function createActionExportSchemaMap(
	exportedActions: Iterable<{ $type: string; exportSchema: z.ZodMiniType }>,
): Map<string, z.ZodMiniType> {
	return new Map(Array.from(exportedActions, (action) => [action.$type, action.exportSchema]));
}

/**
 * The target of a Standard JSON Schema converter's options.
 *
 * @remarks
 * The Standard JSON Schema type leaves the target open so that a converter may support more than the four this one
 * does, and a converter refuses a target it does not support. This one throws before any schema is converted.
 */
function targetOf(options: StandardJSONSchemaV1.Options): JSONSchemaTarget {
	assertJSONSchemaTarget(options.target);
	return options.target;
}

function generateFormConfigJSONSchemaForIO(
	metadataRegistry: FormEngineSchemaMetadataRegistry,
	formConfigValidator: z.ZodMiniType,
	elements: readonly ChildSlotOwner[],
	io: 'input' | 'output',
	options?: { target?: JSONSchemaTarget; hoist?: unknown },
): JSONSchemaObject {
	const hoist = options?.hoist;
	if (hoist !== undefined && hoist !== 'repeated') {
		throw new Error(`The form config schema hoist ${JSON.stringify(hoist)} is not supported. Use 'repeated'.`);
	}
	const target = options?.target ?? 'draft-2020-12';
	const document = generateZodJSONSchemaDocument(formConfigValidator, metadataRegistry, {
		target,
		io,
		schemaId: FORM_CONFIG_SCHEMA_ID,
	});
	composeDocumentChildSlots(document, elements, target);
	return hoist === 'repeated' ? hoistRepeatedSubschemas(document, target) : document;
}

/**
 * Create the JSON Schema serializer used by FormEngine schema artifacts.
 */
function createFormEngineJSONSchemaSerializer(
	metadataRegistry: FormEngineSchemaMetadataRegistry,
	formConfigValidator: z.ZodMiniType,
	elements: readonly ChildSlotOwner[],
	actionExportSchemas?: Map<string, z.ZodMiniType>,
): FormEngineJSONSchemaSerializer {
	const generateCollection: FormEngineJSONSchemaSerializer['generateCollection'] = (options) => {
		const uri = options?.uri ?? defaultCollectionURI;
		const collection = generateZodJSONSchemaCollection(metadataRegistry, { ...options, uri });
		composeCollectionChildSlots(collection, elements, uri, options?.target ?? 'draft-2020-12');
		return collection;
	};

	const generateFormConfig: FormEngineJSONSchemaSerializer['generateFormConfig'] = (options) => {
		return generateFormConfigJSONSchemaForIO(
			metadataRegistry,
			formConfigValidator,
			elements,
			options?.io ?? 'input',
			options,
		);
	};

	const generateActionSchema = (
		actionType: string,
		options?: { target?: JSONSchemaTarget; io?: 'input' | 'output' },
	): JSONSchemaObject | undefined => {
		if (options?.target !== undefined) assertJSONSchemaTarget(options.target);
		const exportSchema = actionExportSchemas?.get(actionType);
		return exportSchema
			? generateZodJSONSchemaDocument(exportSchema, metadataRegistry, {
					target: options?.target,
					io: options?.io,
					schemaId: SchemaMetadataCatalog.entryId(ComponentType.Action, actionType),
				})
			: undefined;
	};

	const formConfigStandardSchema = createStandardJSONSchema(
		VENDOR,
		(options) =>
			generateFormConfigJSONSchemaForIO(metadataRegistry, formConfigValidator, elements, 'input', {
				target: targetOf(options),
				hoist: options.libraryOptions?.hoist,
			}),
		(options) =>
			generateFormConfigJSONSchemaForIO(metadataRegistry, formConfigValidator, elements, 'output', {
				target: targetOf(options),
				hoist: options.libraryOptions?.hoist,
			}),
	);

	const actionConfigStandardSchemas = createStandardJSONSchemaRecord(
		Array.from(actionExportSchemas?.keys() || []),
		VENDOR,
		(actionType, options) => generateActionSchema(actionType, { target: targetOf(options), io: 'input' }),
		(actionType, options) => generateActionSchema(actionType, { target: targetOf(options), io: 'output' }),
	);

	return {
		generateCollection,
		generateFormConfig,
		generateActionConfig: generateActionSchema,
		formConfigStandardSchema,
		actionConfigStandardSchemas,
	};
}

/**
 * Create a schema artifact bundle from the current validator implementation.
 */
export function createFormEngineSchemaArtifacts(
	metadataCatalog: SchemaMetadataCatalog,
	formConfigValidator: z.ZodMiniType,
	elements: readonly ChildSlotOwner[],
	actionExportSchemas?: Map<string, z.ZodMiniType>,
	exportSchemas: ReadonlyMap<string, z.ZodMiniType> = new Map(),
	sharedSchemas: readonly SharedExportSchema[] = [],
): FormEngineSchemaArtifacts {
	const metadataRegistry = createZodRegistryFromCatalog(metadataCatalog, exportSchemas);
	for (const { schema, metadata } of sharedSchemas) metadataRegistry.add(schema, metadata);
	return {
		metadataCatalog,
		metadataRegistry,
		exportSchemas,
		jsonSchema: createFormEngineJSONSchemaSerializer(
			metadataRegistry,
			formConfigValidator,
			elements,
			actionExportSchemas,
		),
	};
}
