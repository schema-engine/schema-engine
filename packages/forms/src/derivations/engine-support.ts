import { prepareElement, widenExport, widenJson, widenValidate } from './bound-props.js';
import { bindElement, moveBoundDefault } from './bound-defaults.js';
import { createDerivedStore } from './derived-store.js';
import { normalizeOrigins } from './origin-fetch.js';
import {
	derivationIssues,
	derivationSourceIssues,
	unknownReferenceIssues,
} from '../lib/validate-form/derivation-checks.js';
import { declaredInputs } from '../lib/validate-form/derivation-schema.js';
import { parseDerivations } from '../lib/validate-form/parse-derivations.js';
import { exportedDerivationSchema } from '../lib/exported-derivation-envelope.js';
import type { FormDerivationInput } from './reference.js';
import type { DerivationSupport } from './support.js';

const DERIVED_CONTENT_RULE =
	'A form lists derivations in derivations: each has an id, a registered $type and inputs that map each input name to a field path or to { $from: id, path? }, the result of another derivation. A result is read with getDerived; derivations may not read each other in a cycle. A field may write { $from: id, path? } as its defaultValue, and then holds the result until the user edits it; with readOnly: true it always does.';

/** Everything the engine does with derivations, reached only through `defineDerivation`. */
export const engineSupport: DerivationSupport = {
	parse: parseDerivations,
	check: derivationIssues,
	unknownReferences: unknownReferenceIssues,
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
	extendCatalog: (catalog, registrations) => ({
		...catalog,
		derivations: registrations.map((registration) => ({
			$type: registration.$type,
			description: registration.metadata.description ?? registration.metadata.name,
			inputs: [...(declaredInputs(registration.input)?.names ?? [])],
		})),
		rules: { ...catalog.rules, derivedContent: DERIVED_CONTENT_RULE },
	}),
	instructions: (catalog) => ({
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
	prepareElement,
	widenValidate,
	widenExport,
	widenJson,
	bindProps: bindElement,
	moveBoundDefault,
};
