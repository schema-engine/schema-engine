import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { boundHydrationDocument, createBoundHydrationEngine } from './bound-props-hydration';

await import('@/components/form-instance.script');

/** The bound element fixture as a server renders it, with no host defined on the server beyond the form's own. */
export function renderBoundHydrationHtml(): string {
	const engine = createBoundHydrationEngine();
	const config = engine.validateForm(boundHydrationDocument());
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}
