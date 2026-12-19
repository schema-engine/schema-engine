import { renderToString } from '@ecopages/jsx/server';
import {
	withRadiantServerCustomElementRenderBridge,
	withServerRadiantElementSsrRuntime,
} from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { disabledArrayConfig, disabledArrayDefaults } from '../support/disabled-array-form';

await import('@/components/form-instance.script');

/** The form of an array that is disabled at first render, as a server renders it. */
export function renderDisabledArraySsrHtml(): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(disabledArrayConfig);
	return withServerRadiantElementSsrRuntime(() =>
		withRadiantServerCustomElementRenderBridge(() =>
			renderToString(FormRenderer({ config, engine, defaultValues: disabledArrayDefaults }), { mode: 'hydrate' }),
		),
	);
}
