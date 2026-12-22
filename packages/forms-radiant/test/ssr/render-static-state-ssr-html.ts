import { renderToString } from '@ecopages/jsx/server';
import {
	withRadiantServerCustomElementRenderBridge,
	withServerRadiantElementSsrRuntime,
} from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/registrations';
import { staticStateConfig } from '../support/static-state-form';

await import('@/components/form-instance.script');

/** A form with a constrained submit button and a constrained field, as a server renders it. */
export function renderStaticStateSsrHtml(): string {
	const engine = createFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(staticStateConfig);
	return withServerRadiantElementSsrRuntime(() =>
		withRadiantServerCustomElementRenderBridge(() =>
			renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
		),
	);
}
