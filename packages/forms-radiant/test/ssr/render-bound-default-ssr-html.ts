import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { boundDefaultDocument, createBoundDefaultEngine } from './bound-default-hydration';

await import('@/components/form-instance.script');

/** The bound default fixture as a server renders it. */
export function renderBoundDefaultHtml(): string {
	const engine = createBoundDefaultEngine();
	const config = engine.validateForm(boundDefaultDocument());
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}
