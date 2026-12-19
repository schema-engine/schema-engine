import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@schema-engine/forms-radiant';
import { acmeElements, createAcmeEngine } from '../support/acme-controls';

await import('@/components/form-instance.script');

export const acmeSsrValues = { one: 2, many: [3, 1], team: 3, channel: 2, topics: [1, 2], volume: 4 };

/** A form of outside tags, each with a start value, as a server renders it: through Radiant's bridge, in hydrate mode. */
export function renderControlFieldSsrHtml({ disabled = false } = {}): string {
	const engine = createAcmeEngine();
	const config = engine.validateForm({
		id: 'acme-ssr',
		steps: [{ id: 'main', title: 'Main', elements: acmeElements.map((element) => ({ ...element, disabled })) }],
	});
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine, defaultValues: acmeSsrValues }), { mode: 'hydrate' }),
	);
}
