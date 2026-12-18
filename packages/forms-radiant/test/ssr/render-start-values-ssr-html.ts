import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

await import('@/components/form-instance.script');

/** A form with one field of each control the server prints a start value for through its own attribute, each with a default. */
export const startValuesSsrConfig = {
	id: 'start-values-ssr',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'checkbox', id: 'terms', name: 'terms', label: 'Terms', defaultValue: true },
				{ $type: 'switch', id: 'alerts', name: 'alerts', label: 'Alerts', defaultValue: true },
				{ $type: 'textarea', id: 'notes', name: 'notes', label: 'Notes', defaultValue: 'Start notes' },
				{ $type: 'input-otp', id: 'code', name: 'code', label: 'Code', defaultValue: '987654' },
			],
		},
	],
};

/** The start values fixture as a server renders it: through Radiant's render bridge, in hydrate mode. */
export function renderStartValuesSsrHtml(): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(startValuesSsrConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}
