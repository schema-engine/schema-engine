import { renderToString } from '@ecopages/jsx/server';
import {
	withRadiantServerCustomElementRenderBridge,
	withServerRadiantElementSsrRuntime,
} from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRosterEngine, rosterConfig, rosterDefaults } from '../support/roster-form';

await import('@/components/form-instance.script');

/** The form of an application's array type, as a server renders it. */
export function renderRosterSsrHtml(): string {
	const engine = createRosterEngine();
	const config = engine.validateForm(rosterConfig);
	return withServerRadiantElementSsrRuntime(() =>
		withRadiantServerCustomElementRenderBridge(() =>
			renderToString(FormRenderer({ config, engine, defaultValues: rosterDefaults }), { mode: 'hydrate' }),
		),
	);
}
