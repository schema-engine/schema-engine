import { renderToString } from '@ecopages/jsx/server';
import {
	withRadiantServerCustomElementRenderBridge,
	withServerRadiantElementSsrRuntime,
} from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/registrations';
import { arrayOfArraysConfig, arrayOfArraysDefaults } from '../support/array-of-arrays-form';

await import('@/components/form-instance.script');

/** The form of an array whose only child is an array, as a server renders it. */
export function renderArrayOfArraysSsrHtml(): string {
	const engine = createFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(arrayOfArraysConfig);
	return withServerRadiantElementSsrRuntime(() =>
		withRadiantServerCustomElementRenderBridge(() =>
			renderToString(FormRenderer({ config, engine, defaultValues: arrayOfArraysDefaults }), { mode: 'hydrate' }),
		),
	);
}
