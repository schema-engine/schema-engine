/** @jsxImportSource react */
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@schema-engine/forms-react';
import { profile, savedProfile } from './config';
import { languagesOf, professionsOf } from './derivations';
import { CATALOGUE_ORIGIN, catalogueServer } from './catalogue-server.helper';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

export const engine = createFormEngine({
	elements: schemaFormRegistrations,
	derivations: [professionsOf, languagesOf],
	fetch: catalogueServer.fetch,
	derivationOrigins: [CATALOGUE_ORIGIN],
});

/** The empty form: the lists are asked for as the visitor chooses a country and an edition. */
export function ProfileForm() {
	return <FormRenderer engine={engine} config={profile} />;
}

/**
 * The form started from a profile saved earlier: its profession and languages are kept while the lists are on
 * their way.
 */
export function SavedProfileForm() {
	return <FormRenderer engine={engine} config={profile} defaultValues={savedProfile} />;
}
