import type * as z from 'zod/mini';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type {
	DerivationCheckOptions,
	DerivationChecks,
	DerivationForm,
} from '../lib/validate-form/derivation-checks.js';
import type { FormValidationIssue } from '../lib/validate-form/issues.js';
import type { ValidateFormOptions } from '../lib/validate-form/options.js';
import type { SourceFields } from '../lib/validate-form/source-fields.js';
import type { ParsedDerivations } from '../lib/validate-form/parse-derivations.js';
import type { ViewCatalog } from '../recipes/types.js';
import type { ComposeExport } from '../lib/export-schema.js';
import type { BoundRender } from './bound-props.js';
import type { DerivedStore, DerivedStoreOptions } from './derived-store.js';
import type { AnyDerivationRegistration, DerivedResult } from './types.js';

/**
 * The key `defineDerivation` hangs a derivation's {@link DerivationSupport} under.
 *
 * @remarks
 * The engine reaches the code that parses, checks and runs derivations only through a registered derivation, so an
 * application that never calls `defineDerivation` does not bundle that code. A symbol key, so it is no key of the
 * registration's own, and one a registry's copy of the registration keeps.
 */
export const derivationSupport: unique symbol = Symbol.for('@schema-engine/forms.derivation-support');

/** What the export reads of an element's registration to say where it takes a reference. */
export interface ExportedElement {
	readonly $type: string;
	readonly schema: StandardSchemaV1;
	readonly bindable?: readonly string[];
	readonly kind: string;
	readonly containerKind?: string;
	readonly childPaths?: readonly unknown[];
}

/** What the engine does with derivations, which only a `defineDerivation` result brings along. */
export interface DerivationSupport {
	readonly parse: (items: unknown, options: Pick<ValidateFormOptions, 'derivations'>) => ParsedDerivations;
	readonly check: (form: DerivationForm, options: DerivationCheckOptions) => DerivationChecks;
	/** The bound-prop issues of a standalone element used with the derivations `ids`: see {@link standaloneBoundIssues}. */
	readonly standaloneBoundIssues: (
		source: SourceFields,
		ids: ReadonlySet<string>,
		registry: DerivationCheckOptions['elements'],
	) => FormValidationIssue[];
	readonly strictIssues: (
		form: { readonly id: string; readonly derivations: readonly unknown[]; readonly source: SourceFields },
		options: DerivationCheckOptions,
	) => FormValidationIssue[];
	readonly origins: (origins: readonly string[]) => readonly string[];
	readonly createStore: (options: DerivedStoreOptions) => DerivedStore;
	readonly extendCatalog: (catalog: ViewCatalog, registrations: readonly AnyDerivationRegistration[]) => ViewCatalog;
	readonly instructions: (catalog: ViewCatalog) => { readonly rules: string[]; readonly sections: string[] };
	readonly exportSchema: (schema: unknown, type: string) => z.ZodMiniType;
	/**
	 * The registration the engine keeps for an element that lists `bindable` keys: its `value` and `derivedRules` read the element
	 * without the keys that hold a reference.
	 */
	readonly prepareElement: <TRegistration extends object>(registration: TRegistration) => TRegistration;
	/**
	 * Widens the `validate` of an element's schema so each `bindable` key may hold a reference, and says why a reference
	 * at a key the schema cannot take is refused.
	 */
	readonly widenValidate: (
		registration: {
			readonly $type: string;
			readonly schema: StandardSchemaV1;
			readonly bindable?: readonly string[];
		},
		validate: StandardSchemaV1['~standard']['validate'],
	) => StandardSchemaV1['~standard']['validate'];
	/**
	 * Widens the schema the JSON Schema export lists an element by, so each `bindable` key, and a typed `defaultValue`, is
	 * `anyOf` its schema and a reference.
	 */
	readonly widenExport: (registration: ExportedElement) => z.ZodMiniType;
	/** Composes the JSON Schema a non-Zod library wrote for an element, so the same keys are `anyOf` what it wrote and a reference. */
	readonly widenJson: (registration: ExportedElement) => ComposeExport;
	/** Moves a `defaultValue` that reads a derivation out of the keys of a normalized field element, into its mark. */
	readonly moveBoundDefault: (snapshot: object) => void;
	/** The props an element renders with, and the result each bound key and its bound default got. */
	readonly bindProps: (
		registration: {
			readonly $type: string;
			readonly schema: StandardSchemaV1;
			readonly bindable?: readonly string[];
		},
		config: Readonly<Record<string, unknown>>,
		read: (id: string) => DerivedResult | undefined,
	) => BoundRender;
}

/** What a registration made by `defineDerivation` carries. */
export interface SupportedDerivation {
	readonly [derivationSupport]: DerivationSupport;
}

/** The support of the derivations in `registry`, or `undefined` when it holds none. */
export function supportOf(registry: { all(): readonly object[] } | undefined): DerivationSupport | undefined {
	const first = registry?.all()[0] as Partial<SupportedDerivation> | undefined;
	return first?.[derivationSupport];
}
