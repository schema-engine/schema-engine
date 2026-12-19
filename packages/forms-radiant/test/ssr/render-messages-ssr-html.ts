import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import type { FormMessages } from '@/components';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { messagesSsrConfig } from './messages-fixture';

await import('@/components/form-instance.script');

/** The messages fixture as a server renders it, with `messages` or none. */
export function renderMessagesSsrHtml(messages?: FormMessages): string {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const config = engine.validateForm(messagesSsrConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine, messages }), { mode: 'hydrate' }),
	);
}
