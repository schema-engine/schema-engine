import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import type { FormMessages } from '@/components';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { requiredGroup } from './required-group';

await import('@/components/form-instance.script');

/** A required group with a `requiredText` of its own as a server renders it in a form with `messages`. */
export function renderRequiredTextSsrHtml(messages?: FormMessages): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm({ id: 'required-text', steps: [{ id: 'main', title: 'Main', elements: [] }] });
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine, messages, children: requiredGroup('Pflicht') }), {
			mode: 'hydrate',
		}),
	);
}

/** The same group as a server renders it with no renderer around it. */
export function renderRequiredGroupSsrHtml(requiredText?: string): string {
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(requiredGroup(requiredText), { mode: 'hydrate' }),
	);
}
