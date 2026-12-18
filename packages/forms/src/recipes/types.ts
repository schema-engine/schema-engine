import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { RecipeMetadata, ProtocolRecipeSlotSchemas, ProtocolRecipeSpec } from '@schema-engine/layout';
import type { RecipeKind, RecipeSlot } from './protocol.js';

export type { RecipeKind, RecipeSlot } from './protocol.js';

export type RecipeSlotSchemas = ProtocolRecipeSlotSchemas<RecipeSlot>;

export interface RecipeDescriptor {
	$type: string;
	kind: RecipeKind;
	slots: RecipeSlot[];
	metadata: RecipeMetadata;
	viewSchema: Record<string, unknown>;
}

/** What an author needs to know to list a derivation in a form: its `$type`, what it computes and the names of its inputs. */
export interface DerivationDescriptor {
	$type: string;
	description: string;
	inputs: string[];
}

/**
 * What an author can write in a form: the registered recipes, the registered derivations and the rules between them.
 *
 * @remarks `derivations` and `rules.derivedContent` are absent for an engine with no derivation registered.
 */
export interface ViewCatalog {
	recipes: RecipeDescriptor[];
	derivations?: DerivationDescriptor[];
	rules: {
		noViewSingleStep: string;
		noViewMultiStep: string;
		oneViewPerForm: string;
		derivedContent?: string;
	};
}

/**
 * A form recipe spec: the layout recipe spec on the forms protocol.
 *
 * @remarks
 * `appearanceAxes` is declared per slot; see {@link ProtocolRecipeSpec.appearanceAxes}.
 */
export type RecipeSpec<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
	TSlots extends RecipeSlotSchemas = RecipeSlotSchemas,
> = ProtocolRecipeSpec<RecipeSlot, RecipeKind, TType, TSchema, TSlots>;

/**
 * Render payload an adapter binds to a spec: `slots` holds exactly the spec's non-shell slots,
 * each required. `shell` is required only when the spec declares a shell config; a spec without
 * one may still bind a shell component (the stack shell has no config).
 *
 * @remarks
 * Adapters supply the component types, so a payload that omits a declared slot, or adds an
 * undeclared one, fails to type-check at the binding site.
 */
export type RecipeRenderPayload<TSlots extends RecipeSlotSchemas, TShell, TSlot> = ('shell' extends keyof TSlots
	? { shell: TShell }
	: { shell?: TShell }) & {
	slots: { [K in Exclude<keyof TSlots, 'shell'>]-?: TSlot };
};

export interface FormShellLayout<TNode> {
	slots: {
		header?: TNode;
		progress?: TNode;
		content: TNode;
		actions?: TNode;
	};
	viewConfig: Record<string, unknown>;
}
