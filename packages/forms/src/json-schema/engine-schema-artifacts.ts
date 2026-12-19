import * as z from 'zod/mini';
import { assertStandardSchema } from '@schema-engine/registry';
import {
	createAppearanceSchema,
	ElementGridConfigSchema,
	GridBreakpointConfigSchema,
	GridLayoutConfigSchema,
	ItemGridBreakpointSchema,
	withAppearanceAxes,
	withSlotAppearanceAxes,
	type LayoutTheme,
} from '@schema-engine/layout';
import { ComponentType } from '../engine/component-type.js';
import { catalogSeedOf, type FormEngine } from '../engine/form-engine.js';
import {
	createActionExportSchemaMap,
	createFormEngineSchemaArtifacts,
	type FormEngineSchemaArtifacts,
	type SharedExportSchema,
} from '../engine/schema-artifacts.js';
import { SchemaMetadataCatalog } from '../engine/schema-metadata-catalog.js';
import { derivationExportSupport } from '../derivations/export-support.js';
import { supportOf } from '../derivations/support.js';
import { ELEMENT_CHILDREN_KEY } from '../lib/element-children.js';
import { withExportedRules } from '../lib/exported-rules.js';
import { composeActionEnvelope, withActionEnvelope } from '../lib/exported-action-envelope.js';
import { resolveExportSchema } from '../lib/export-schema.js';
import { createExportedRecipeView } from '../lib/exported-recipe-view.js';
import { ConstraintLogicSchema } from '../schemas/base-field.js';
import { createFormConfigShape } from '../schemas/form-config-shape.js';
import type { ValidationRegistry } from '../schemas/validation/index.js';
import type { AnyActionRegistration, AnyElementRegistration, AnyRecipeRegistration } from '../types/registration.js';

/** What the export reads of the derivations of an engine that registers one. */
type DerivationExport = typeof derivationExportSupport;

/** What the export reads of an engine: its registries, its validation rules and its layout theme. */
export type JSONSchemaEngine = Pick<
	FormEngine,
	'elements' | 'recipes' | 'actions' | 'derivations' | 'validations' | 'getLayout'
>;

function createUnionSchema(schemas: z.ZodMiniType[]): z.ZodMiniType {
	if (schemas.length === 0) {
		return z.never();
	}
	if (schemas.length === 1) {
		return schemas[0];
	}
	return z.union(schemas as [z.ZodMiniType, z.ZodMiniType, ...z.ZodMiniType[]]);
}

/**
 * What a registration contributes to the schema catalog and the JSON Schema export: its `$type`,
 * its own validator schema, the schema the export lists it by, and its catalog metadata.
 */
type ExportRegistration = {
	$type: string;
	schema: unknown;
	exportSchema: z.ZodMiniType;
	metadata: { name: string; description?: string; category?: string };
};

/** The union of what the export lists the registrations of one kind by, for the form config. */
function createRegistrationSchema(registrations: ExportRegistration[]): z.ZodMiniType {
	return createUnionSchema(registrations.map((registration) => registration.exportSchema));
}

/**
 * The open object the export lists a registration by when it cannot read its schema: its `$type`, the
 * `appearance` it may pick when it has one, and the key of its children when it holds any.
 *
 * @remarks
 * Every registration kind is listed this way, so each is a definition of the document and an entry of the collection
 * like one that exports itself, and a container's slot can be typed there. The slot is an optional list with open
 * items, which the export then types by what the container accepts (see `composeDocumentChildSlots`), since forms
 * reads `elements` only as a list, whatever the container's `containerKind`, and reports an issue for anything else.
 */
function createOpenEnvelope($type: string, appearance?: z.ZodMiniType, holdsChildren = false): z.ZodMiniType {
	return z.looseObject({
		$type: z.literal($type),
		...(appearance ? { appearance: z.optional(appearance) } : {}),
		...(holdsChildren ? { [ELEMENT_CHILDREN_KEY]: z.optional(z.array(z.unknown())) } : {}),
	});
}

/**
 * The schema the JSON Schema export lists a recipe by, with each slot's `appearance` closed over the axes it declares.
 *
 * @remarks
 * A recipe with `slotSchemas` is exported from them, because its own schema is a Standard Schema that can come from
 * any library; see {@link createExportedRecipeView}. One without them (written by hand) is read from its own schema
 * by {@link resolveExportSchema}, and listed by its `$type` alone when the export cannot read it.
 */
function exportedRecipeView(recipe: AnyRecipeRegistration, layout: LayoutTheme): z.ZodMiniType {
	const slotAxes: Readonly<Record<string, readonly string[] | undefined>> = recipe.appearanceAxes ?? {};
	if (recipe.slotSchemas) {
		const view = createExportedRecipeView(recipe.$type, recipe.slotSchemas, (slot) =>
			withAppearanceAxes(z.looseObject({}), layout.appearance, slotAxes[slot]),
		);
		return withSlotAppearanceAxes(view, layout.appearance, slotAxes);
	}
	const source = resolveExportSchema(recipe.schema, () => createOpenEnvelope(recipe.$type));
	if (source.kind === 'zod') return withSlotAppearanceAxes(source.schema, layout.appearance, recipe.appearanceAxes);
	return source.kind === 'standard' ? source.schema : createOpenEnvelope(recipe.$type);
}

/**
 * The registrations of one registry as the JSON Schema export lists them: the schema of an element
 * or recipe is closed over the axes it declares, built from the layout theme's axes.
 *
 * @remarks
 * Validation parses the registration's own schema, and the catalog keeps associating it, so only
 * the export sees the closed one. Computed once per registration, so the form config union and the
 * metadata registry hold the same schema object and the export refers to it by its id.
 *
 * An element whose schema the export cannot read is listed by an open envelope that holds its `$type`, the axes it
 * declares, because a pick is checked whatever the schema, and its children key when it is a container. Its children
 * are typed with those of every other container, after conversion (see `composeDocumentChildSlots`).
 *
 * With `ruleSchema`, an element's `rules` are typed as that schema, so the export lists each registered rule. With the
 * derivation `support` of an engine that registers derivations, each key an element lists as `bindable` is `anyOf` its own
 * schema and a reference.
 */
function toExportRegistrations(
	registrations: Iterable<AnyElementRegistration | AnyRecipeRegistration | AnyActionRegistration>,
	componentType: ComponentType,
	layout: LayoutTheme,
	ruleSchema?: z.ZodMiniType,
	support?: DerivationExport,
): ExportRegistration[] {
	return Array.from(registrations, (registration) => ({
		$type: registration.$type,
		schema: registration.schema,
		exportSchema: exportSchemaOf(registration, componentType, layout, ruleSchema, support),
		metadata: registration.metadata,
	}));
}

/** The schema the export lists one registration by, see {@link toExportRegistrations}. */
function exportSchemaOf(
	registration: AnyElementRegistration | AnyRecipeRegistration | AnyActionRegistration,
	componentType: ComponentType,
	layout: LayoutTheme,
	ruleSchema?: z.ZodMiniType,
	support?: DerivationExport,
): z.ZodMiniType {
	if (componentType === ComponentType.Recipe)
		return exportedRecipeView(registration as AnyRecipeRegistration, layout);
	const openEnvelope = () => {
		if (componentType !== ComponentType.Element) {
			const envelope = createOpenEnvelope(registration.$type);
			return componentType === ComponentType.Action ? withActionEnvelope(envelope, registration.$type) : envelope;
		}
		const element = registration as AnyElementRegistration;
		return createOpenEnvelope(
			element.$type,
			createAppearanceSchema(layout.appearance, element.appearanceAxes ?? []),
			element.childPaths !== undefined,
		);
	};
	const source = resolveExportSchema(
		registration.schema,
		openEnvelope,
		componentType === ComponentType.Action
			? (own, options) => composeActionEnvelope(own, registration.$type, options)
			: componentType === ComponentType.Element
				? support?.widenJson(registration as AnyElementRegistration)
				: undefined,
	);
	if (source.kind === 'standard') return source.schema;
	if (source.kind === 'open') return openEnvelope();
	if (componentType !== ComponentType.Element) return withActionEnvelope(registration.schema, registration.$type);
	const element = registration as AnyElementRegistration;
	const withAppearance = withAppearanceAxes(
		support ? support.widenExport(element) : registration.schema,
		layout.appearance,
		element.appearanceAxes,
	);
	return ruleSchema ? withExportedRules(withAppearance, ruleSchema) : withAppearance;
}

/**
 * The subschemas every element, step or form shares, which the JSON Schema export defines once under its definitions
 * and refers to by id.
 *
 * @remarks
 * Zod writes a schema its registry gives an id as a definition and a `$ref` wherever it is used, in the form the
 * target takes (`$defs`, `definitions`, an `allOf` around a `$ref` with siblings), so the export stays lossless.
 * Written in place, the grid and the constraints of each element made most of the document. An element that declares
 * its own grid schema, not this one, is written in place.
 */
const SHARED_EXPORT_SCHEMAS: readonly SharedExportSchema[] = [
	{ schema: ElementGridConfigSchema, metadata: { id: 'grid-item' } },
	{ schema: ItemGridBreakpointSchema, metadata: { id: 'grid-item-breakpoint' } },
	{ schema: GridLayoutConfigSchema, metadata: { id: 'grid-layout' } },
	{ schema: GridBreakpointConfigSchema, metadata: { id: 'grid-layout-breakpoint' } },
	{ schema: ConstraintLogicSchema, metadata: { id: 'constraint' } },
];

/** The id the JSON Schema export defines the rule union by, so each element refers to it. */
const RULE_EXPORT_ID = 'validation-rule';

/**
 * The schema of a rule as the JSON Schema export lists it: any one of the registered rules, each by
 * its own schema, so a custom rule and a replaced built-in show the options their registration declares.
 *
 * @remarks
 * Each rule's schema is read by {@link resolveExportSchema}: one the export cannot read is listed by its `$type`
 * alone, with no options. The union is built once and carries an id in the metadata registry, so the export defines
 * it once and each element refers to it.
 */
function createRuleExportSchema(validations: ValidationRegistry): z.ZodMiniType {
	return createUnionSchema(
		validations.all().map((registration) => {
			const open = () => createOpenEnvelope(registration.$type);
			const source = resolveExportSchema(registration.schema, open);
			return source.kind === 'open' ? open() : source.schema;
		}),
	);
}

function createFormConfigSchema(
	elementsUnion: z.ZodMiniType,
	recipes: ExportRegistration[],
	actions: ExportRegistration[],
	derivations: ExportRegistration[],
	layout: LayoutTheme,
) {
	const recipesUnion = createRegistrationSchema(recipes);
	const actionsUnion = createRegistrationSchema(actions);
	const derivationsUnion = createRegistrationSchema(derivations);

	return createFormConfigShape({
		elements: elementsUnion,
		view: recipes.length > 0 ? recipesUnion : z.never(),
		actions: actionsUnion,
		derivations: derivationsUnion,
		appearance: createAppearanceSchema(layout.appearance),
	});
}

/**
 * Writes a registration's catalog entry, keyed by {@link SchemaMetadataCatalog.entryId}.
 *
 * @remarks
 * Overwrites any existing entry for that id, so an overriding registration's
 * title and description follow the same last-wins rule as the registration.
 */
function registerSchemaMetadata(
	catalog: SchemaMetadataCatalog,
	componentType: ComponentType,
	registration: Pick<ExportRegistration, '$type' | 'schema' | 'metadata'>,
): void {
	const id = SchemaMetadataCatalog.entryId(componentType, registration.$type);
	catalog.register(assertStandardSchema(registration.schema, `Registration '${id}' schema`), {
		id,
		componentType,
		title: registration.metadata.name,
		description: registration.metadata.description,
		category: registration.metadata.category,
	});
}

const artifacts = new WeakMap<object, FormEngineSchemaArtifacts>();

/**
 * The schemas the JSON Schema export of an engine reads, built from its registries on the first export and kept for
 * the engine, which never changes after it is built.
 *
 * @remarks
 * The catalog starts from the entries `createFormEngine({ catalog })` was given, and every registration is written over
 * them, so an overriding registration's title and description follow the same last-wins rule as the registration.
 */
export function schemaArtifactsOf(engine: JSONSchemaEngine): FormEngineSchemaArtifacts {
	const known = artifacts.get(engine);
	if (known) return known;
	const layout = engine.getLayout();
	const support = supportOf(engine.derivations) ? derivationExportSupport : undefined;
	const ruleSchema = createRuleExportSchema(engine.validations);
	const exportedElements = toExportRegistrations(
		engine.elements.all(),
		ComponentType.Element,
		layout,
		ruleSchema,
		support,
	);
	const exportedRecipes = toExportRegistrations(engine.recipes.all(), ComponentType.Recipe, layout);
	const exportedActions = toExportRegistrations(engine.actions.all(), ComponentType.Action, layout);
	const exportedDerivations: ExportRegistration[] = engine.derivations.all().map((registration) => ({
		$type: registration.$type,
		schema: registration.schema,
		exportSchema: support?.exportSchema(registration.schema, registration.$type) ?? registration.schema,
		metadata: registration.metadata,
	}));

	const exportSchemas = new Map<string, z.ZodMiniType>();
	for (const [componentType, exported] of [
		[ComponentType.Element, exportedElements],
		[ComponentType.Recipe, exportedRecipes],
		[ComponentType.Action, exportedActions],
		[ComponentType.Derivation, exportedDerivations],
	] as const) {
		for (const item of exported) {
			if (item.exportSchema !== item.schema) {
				exportSchemas.set(SchemaMetadataCatalog.entryId(componentType, item.$type), item.exportSchema);
			}
		}
	}

	const metadataCatalog = catalogSeedOf(engine)?.clone() ?? new SchemaMetadataCatalog();
	for (const [componentType, registrations] of [
		[ComponentType.Element, exportedElements],
		[ComponentType.Recipe, exportedRecipes],
		[ComponentType.Action, exportedActions],
		[ComponentType.Derivation, exportedDerivations],
		[ComponentType.Axis, layout.appearance.all()],
	] as const) {
		for (const item of registrations) {
			registerSchemaMetadata(metadataCatalog, componentType, item);
		}
	}

	const formConfigSchema = createFormConfigSchema(
		createRegistrationSchema(exportedElements),
		exportedRecipes,
		exportedActions,
		exportedDerivations,
		layout,
	);
	const created = createFormEngineSchemaArtifacts(
		metadataCatalog,
		formConfigSchema,
		engine.elements.all(),
		createActionExportSchemaMap(exportedActions),
		exportSchemas,
		[
			{
				schema: ruleSchema,
				metadata: {
					id: RULE_EXPORT_ID,
					title: 'Validation rule',
					description: 'Any one of the rules the engine registers, with its options.',
					componentType: ComponentType.Validation,
				},
			},
			...SHARED_EXPORT_SCHEMAS,
		],
	);
	artifacts.set(engine, created);
	return created;
}
