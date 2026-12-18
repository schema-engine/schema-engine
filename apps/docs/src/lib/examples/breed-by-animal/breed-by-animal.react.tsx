/** @jsxImportSource react */
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@schema-engine/forms-react';
import { breeds, fetchedBreedsForm } from './config';
import { breedsOf, fetchedBreeds } from './derivations';
import { BREEDS_ORIGIN, breedsServer } from './breeds-server.helper';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

export const engine = createFormEngine({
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
