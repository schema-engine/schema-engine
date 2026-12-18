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

/**
 * The start values fixture as a server renders it: through Radiant's render bridge, in hydrate mode.
 *
 * @remarks
 * With a `snapshot`, the server renders the values a visitor had typed while the form keeps its config defaults,
 * as it does for a form the server refused.
 */
export function renderStartValuesSsrHtml(snapshot?: {
	values: Record<string, unknown>;
	rowIds: Record<string, string[]>;
}): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(startValuesSsrConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine, snapshot }), { mode: 'hydrate' }),
	);
}

/** The values the snapshot fixture renders, all different from the defaults of `startValuesSsrConfig`. */
export const typedStartValues = { terms: false, alerts: false, notes: 'Typed notes', code: '123456' };

/** Textareas whose defaults open with each kind of line break, rendered by the server. */
export function renderTextareaBreaksHtml(): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm({
		id: 'textarea-breaks',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'textarea', id: 'lf', name: 'lf', defaultValue: '\nfirst' },
					{ $type: 'textarea', id: 'cr', name: 'cr', defaultValue: '\rfirst' },
					{ $type: 'textarea', id: 'crlf', name: 'crlf', defaultValue: '\r\nfirst' },
				],
			},
		],
	});
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}
