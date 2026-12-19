import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer, type FormMessages } from '@schema-engine/forms-radiant';
import { acmeElements, createAcmeEngine } from '../support/acme-controls';

await import('@/components/form-instance.script');

export const acmeSsrValues = { one: 2, many: [3, 1], team: 3, channel: 2, topics: [1, 2], volume: 4 };

/** A form of outside tags, each with a start value, as a server renders it: through Radiant's bridge, in hydrate mode. */
export function renderControlFieldSsrHtml({
	disabled = false,
	readOnly = false,
	locked = false,
	messages,
}: { disabled?: boolean; readOnly?: boolean; locked?: boolean; messages?: FormMessages } = {}): string {
	const engine = createAcmeEngine();
	const elements = acmeElements.map((element) => ({
		...element,
		disabled,
		readOnly,
		constraints: locked ? [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }] : undefined,
	}));
	const mode = { $type: 'input', id: 'mode', name: 'mode', label: 'Mode', defaultValue: 'lock' };
	const config = engine.validateForm({
		id: 'acme-ssr',
		steps: [{ id: 'main', title: 'Main', elements: locked ? [mode, ...elements] : elements }],
	});
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine, messages, defaultValues: acmeSsrValues }), { mode: 'hydrate' }),
	);
}
