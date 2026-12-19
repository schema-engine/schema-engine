import { renderToString } from '@ecopages/jsx/server';
import {
	withRadiantServerCustomElementRenderBridge,
	withServerRadiantElementSsrRuntime,
} from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { hiddenContainerConfig, hiddenContainerDefaults } from '../support/hidden-container-form';

await import('@/components/form-instance.script');

/** The form of containers that are hidden at first render, as a server renders it. */
export function renderHiddenContainerSsrHtml(): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(hiddenContainerConfig);
	return withServerRadiantElementSsrRuntime(() =>
		withRadiantServerCustomElementRenderBridge(() =>
			renderToString(FormRenderer({ config, engine, defaultValues: hiddenContainerDefaults }), {
				mode: 'hydrate',
			}),
		),
	);
}
