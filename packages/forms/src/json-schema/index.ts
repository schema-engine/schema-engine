/**
 * @schema-engine/forms/json-schema
 *
 * The JSON Schema export and the authoring text of a form engine, as functions that take the engine.
 *
 * @remarks
 * An app that only validates and renders a form never imports this entry, so it ships none of the code that writes
 * JSON Schema (Zod's converter included). `FormEngine` has none of these members for the same reason: a bundler cannot
 * drop the method of a class. Each function returns what the method of the same name returned before it moved, and the
 * schemas it reads are built on the first call for an engine and kept for it.
 */

import type { JSONSchemaTarget } from '@schema-engine/registry';
import { derivationExportSupport } from '../derivations/export-support.js';
import { supportOf } from '../derivations/support.js';
import type { AnyRecipeRegistration } from '../types/registration.js';
import type { FormConfigSchemaHoist } from '../engine/schema-artifacts.js';
import { ComponentType } from '../engine/component-type.js';
import { SchemaMetadataCatalog } from '../engine/schema-metadata-catalog.js';
import {
	describeRecipeFromRegistration,
	describeViewCatalogFromRecipes,
	getAuthoringInstructionsFromCatalog,
} from '../lib/authoring-catalog.js';
import { logger } from '../lib/logger.js';
import type { StandardJSONSchemaV1 } from '../lib/standard-json-schema.js';
import { generateZodJSONSchemaDocument } from '../lib/zod-json-schema.js';
import type { RecipeDescriptor, ViewCatalog } from '../recipes/types.js';
import { schemaArtifactsOf, type JSONSchemaEngine } from './engine-schema-artifacts.js';
import type * as z from 'zod/mini';

export type { FormConfigSchemaHoist } from '../engine/schema-artifacts.js';
export type { SchemaMetadataCatalog } from '../engine/schema-metadata-catalog.js';
export type { JSONSchemaEngine } from './engine-schema-artifacts.js';
export type { JSONSchemaObject } from '../lib/standard-json-schema.js';
export { withJsonSchema, type SubmissionSchemaWithJsonSchema } from './submission-json-schema.js';

/**
 * The JSON Schema of the form config authors write, for editor autocomplete.
 *
 * @remarks
 * `io` defaults to `'input'`, as it does for {@link generateJSONSchemaCollection} and {@link generateActionConfigSchema}:
 * the export describes what authors write, and an element schema that pipes a transform has no JSON Schema for its
 * output side, so `io: 'output'` throws for an engine that registers one.
 *
 * `target` is a Standard JSON Schema name: `'draft-2020-12'` (the default), `'draft-07'`, `'draft-04'` or
 * `'openapi-3.0'`. Any other value throws before a schema is converted.
 *
 * The document defines each registration (`element:<type>`), the `validation-rule` union and the shared
 * subschemas (`grid-item`, `grid-item-breakpoint`, `grid-layout`, `grid-layout-breakpoint`, `constraint`) once.
 * `hoist: 'repeated'` also defines every other subschema it would write more than once, under a name of its content; see
 * {@link FormConfigSchemaHoist}. Any other value throws.
 */
export function generateFormConfigSchema(
	engine: JSONSchemaEngine,
	options?: {
		target?: JSONSchemaTarget;
		io?: 'input' | 'output';
		hoist?: FormConfigSchemaHoist;
	},
) {
	return schemaArtifactsOf(engine).jsonSchema.generateFormConfig(options);
}

/** The JSON Schema of an action's config, or `undefined` when the engine registers no such action. */
export function generateActionConfigSchema(
	engine: JSONSchemaEngine,
	actionType: string,
	options?: {
		target?: JSONSchemaTarget;
		io?: 'input' | 'output';
	},
) {
	return schemaArtifactsOf(engine).jsonSchema.generateActionConfig(actionType, options);
}

/**
 * The JSON Schema of every registration, one entry each, for a tool that takes a collection of schemas.
 *
 * @remarks
 * `target` is a Standard JSON Schema name (`'draft-2020-12'`, the default, `'draft-07'`, `'draft-04'` or
 * `'openapi-3.0'`). Any other value throws before a schema is converted, as it does for {@link generateFormConfigSchema}
 * and {@link generateActionConfigSchema}.
 */
export function generateJSONSchemaCollection(
	engine: JSONSchemaEngine,
	options?: {
		target?: JSONSchemaTarget;
		uri?: (id: string) => string;
		io?: 'input' | 'output';
	},
) {
	return schemaArtifactsOf(engine).jsonSchema.generateCollection(options);
}

/**
 * The form config schema as a Standard JSON Schema.
 *
 * @remarks
 * Its converters write what {@link generateFormConfigSchema} writes for the same target, and take
 * `libraryOptions: { hoist: 'repeated' }` for its `hoist` option.
 */
export function getFormConfigStandardSchema(engine: JSONSchemaEngine): StandardJSONSchemaV1 {
	return schemaArtifactsOf(engine).jsonSchema.formConfigStandardSchema;
}

/** The config schema of one action as a Standard JSON Schema, or `undefined` when the engine registers no such action. */
export function getActionConfigStandardSchema(
	engine: JSONSchemaEngine,
	actionType: string,
): StandardJSONSchemaV1 | undefined {
	return schemaArtifactsOf(engine).jsonSchema.actionConfigStandardSchemas[actionType];
}

/**
 * The titles, descriptions and categories of the engine's registrations, keyed by catalog id (`element:text`).
 *
 * @remarks Starts from the entries `createFormEngine({ catalog })` was given, with each registration written over them.
 */
export function getSchemaCatalog(engine: JSONSchemaEngine): SchemaMetadataCatalog {
	return schemaArtifactsOf(engine).metadataCatalog;
}

/**
 * The schema a recipe's view is listed by in the export, written as input: authors may omit prefaulted slots and
 * defaulted keys, so only `$type` is required.
 *
 * @remarks
 * Uses the schema the export lists the recipe by, which lists each slot's declared appearance axes, so a view document
 * gets the same autocomplete as the form config. A recipe whose schema cannot be converted is `{}`, with a warning.
 */
function recipeViewSchema(engine: JSONSchemaEngine, recipe: AnyRecipeRegistration): Record<string, unknown> {
	const artifacts = schemaArtifactsOf(engine);
	const id = SchemaMetadataCatalog.entryId(ComponentType.Recipe, recipe.$type);
	try {
		return generateZodJSONSchemaDocument(
			(artifacts.exportSchemas.get(id) ?? recipe.schema) as z.ZodMiniType,
			artifacts.metadataRegistry,
			{
				target: 'draft-2020-12',
				io: 'input',
				schemaId: id,
			},
		) as Record<string, unknown>;
	} catch (error) {
		logger.warn('Could not generate recipe view schema', {
			recipe: recipe.$type,
			error: error instanceof Error ? error.message : 'A non-Error value was thrown',
		});
		return {};
	}
}

/** What an author or an agent reads of one registered recipe: its slots, its metadata and the schema of its view. */
export function describeRecipe(engine: JSONSchemaEngine, $type: string): RecipeDescriptor {
	const recipe = engine.recipes.get($type);
	if (!recipe) {
		throw new Error(`Unknown recipe '${$type}'. Register it with createFormEngine({ recipes: [...] }).`);
	}
	return describeRecipeFromRegistration(recipe, (r) => recipeViewSchema(engine, r));
}

/** The registered recipes with their view schemas, the rules of a view, and the registered derivations when the engine has any. */
export function describeViewCatalog(engine: JSONSchemaEngine): ViewCatalog {
	const catalog = describeViewCatalogFromRecipes(engine.recipes.all(), (r) => recipeViewSchema(engine, r));
	return supportOf(engine.derivations)
		? derivationExportSupport.extendCatalog(catalog, engine.derivations.all())
		: catalog;
}

/** The instructions an author or an agent reads: the rules of a form, the registered recipes and the registered derivations. */
export function getAuthoringInstructions(engine: JSONSchemaEngine): string {
	const catalog = describeViewCatalog(engine);
	return getAuthoringInstructionsFromCatalog(
		catalog,
		supportOf(engine.derivations) ? derivationExportSupport.instructions(catalog) : undefined,
	);
}
