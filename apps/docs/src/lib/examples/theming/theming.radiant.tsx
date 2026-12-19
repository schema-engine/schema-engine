import { NotificationActionRegistration, createFormEngine } from '@schema-engine/forms';
import { CardRecipe, FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { themedForm } from './config';
import { theme } from './theme';

/** The same compiled theme goes in as `layout`: both renderers carry one `data-se-theme`. */
export const engine = createFormEngine({
	elements: schemaFormRegistrations,
	recipes: [CardRecipe],
	layout: theme,
	actions: [NotificationActionRegistration],
});

/** Renders the themed form. */
export function ThemedForm() {
	return <FormRenderer engine={engine} config={themedForm} />;
}
