import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import type { FormStateErrorsInput } from '@schema-engine/forms/state-container';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

/** A form a server refused: an email it says is taken, a name it accepted, and a list of contacts. */
export const refusedConfig = {
	id: 'refused',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'email', name: 'email', label: 'Email' },
				{ $type: 'input', id: 'name', name: 'name', label: 'Name' },
				{
					$type: 'arrayElements',
					id: 'contacts',
					name: 'contacts',
					elements: [{ $type: 'input', id: 'phone', name: 'phone', label: 'Phone' }],
					initialValues: { phone: '' },
				},
			],
		},
	],
};

/** What the visitor posted. */
export const refusedValues = { email: 'ada@example.com', name: 'Ada', contacts: [{ phone: '123' }] };

/** The server's answer to that post. */
export const refusedErrors: FormStateErrorsInput = {
	email: { type: 'taken', message: 'That email is taken' },
	'contacts.0.phone': { type: 'format', message: 'Not a phone number' },
};

/** The refused form rendered again on the server, with the errors or without them. */
export function renderServerErrorsHtml(serverErrors?: FormStateErrorsInput): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(refusedConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(
			FormRenderer({
				config,
				engine,
				snapshot: { values: refusedValues, rowIds: { contacts: ['contact-1'] } },
				serverErrors,
			}),
			{ mode: 'hydrate' },
		),
	);
}
