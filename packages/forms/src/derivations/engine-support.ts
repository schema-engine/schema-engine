import { prepareElement, widenValidate } from './bound-props.js';
import { bindElement, moveBoundDefault } from './bound-defaults.js';
import { createDerivedStore } from './derived-store.js';
import { normalizeOrigins } from './origin-fetch.js';
import {
	derivationIssues,
	derivationSourceIssues,
	standaloneBoundIssues,
} from '../lib/validate-form/derivation-checks.js';
import { parseDerivations } from '../lib/validate-form/parse-derivations.js';
import type { FormDerivationInput } from './reference.js';
import type { DerivationSupport } from './support.js';

/** Everything the engine does with derivations, reached only through `defineDerivation`. */
export const engineSupport: DerivationSupport = {
	parse: parseDerivations,
	check: derivationIssues,
	standaloneBoundIssues,
	strictIssues: ({ id, derivations, source }, options) => {
		const entries = derivations.flatMap((authored, index) => {
			const item = authored as FormDerivationInput;
			const registration = options.derivations?.get(item.$type);
			return registration ? [{ index, item, registration }] : [];
		});
		return derivationSourceIssues(
			{ id, entries, ids: new Set(entries.map(({ item }) => item.id)), source },
			options,
		);
	},
	origins: normalizeOrigins,
	createStore: createDerivedStore,
	prepareElement,
	widenValidate,
	bindProps: bindElement,
	moveBoundDefault,
};
