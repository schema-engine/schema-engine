import { createRadiantFormEngine, FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { breeds, fetchedBreedsForm } from './config';
import { breedsOf, fetchedBreeds } from './derivations';
import { BREEDS_ORIGIN, breedsServer } from './breeds-server.helper';

export const engine = createRadiantFormEngine({
	elements: schemaFormRegistrations,
	derivations: [breedsOf, fetchedBreeds],
	fetch: breedsServer.fetch,
	derivationOrigins: [BREEDS_ORIGIN],
});

/** The form whose breeds are looked up in a table. */
export function BreedPicker() {
	return <FormRenderer engine={engine} config={breeds} />;
}

/** The form whose breeds are asked of a server. */
export function FetchedBreedPicker() {
	return <FormRenderer engine={engine} config={fetchedBreedsForm} />;
}
