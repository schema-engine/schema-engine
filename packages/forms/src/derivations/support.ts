import type * as z from 'zod/mini';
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
import type { DerivedStore, DerivedStoreOptions } from './derived-store.js';
import type { AnyDerivationRegistration } from './types.js';

/**
 * The key `defineDerivation` hangs a derivation's {@link DerivationSupport} under.
 *
 * @remarks
 * The engine reaches the code that parses, checks and runs derivations only through a registered derivation, so an
 * application that never calls `defineDerivation` does not bundle that code. A symbol key, so it is no key of the
 * registration's own, and one a registry's copy of the registration keeps.
 */
export const derivationSupport: unique symbol = Symbol.for('@schema-engine/forms.derivation-support');

/** What the engine does with derivations, which only a `defineDerivation` result brings along. */
export interface DerivationSupport {
	readonly parse: (items: unknown, options: Pick<ValidateFormOptions, 'derivations'>) => ParsedDerivations;
	readonly check: (form: DerivationForm, options: DerivationCheckOptions) => DerivationChecks;
	readonly strictIssues: (
		form: { readonly id: string; readonly derivations: readonly unknown[]; readonly source: SourceFields },
		options: DerivationCheckOptions,
	) => FormValidationIssue[];
	readonly origins: (origins: readonly string[]) => readonly string[];
	readonly createStore: (options: DerivedStoreOptions) => DerivedStore;
	readonly extendCatalog: (catalog: ViewCatalog, registrations: readonly AnyDerivationRegistration[]) => ViewCatalog;
	readonly instructions: (catalog: ViewCatalog) => { readonly rules: string[]; readonly sections: string[] };
	readonly exportSchema: (schema: unknown, type: string) => z.ZodMiniType;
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
