import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@schema-engine/forms-radiant';
import { acmeElements, createAcmeEngine } from '../support/acme-controls';
import { createBuiltInEngine } from '../support/built-in-controls';

await import('@/components/form-instance.script');

const options = acmeElements[0].options;

/** One field of each host, the number one included, and hosts a server prints with no value. */
const elements = [
	...acmeElements,
	{ $type: 'number', id: 'count', name: 'count', label: 'Count' },
	{ $type: 'select', id: 'blank', name: 'blank', label: 'Blank', options },
	{ $type: 'select', id: 'none', name: 'none', label: 'None', options, multiple: true },
	{ $type: 'combobox', id: 'open', name: 'open', label: 'Open', options },
	{ $type: 'radio', id: 'unticked', name: 'unticked', label: 'Unticked', options },
	{ $type: 'slider', id: 'unset', name: 'unset', label: 'Unset', min: 0, max: 10, step: 1 },
	{ $type: 'number', id: 'empty', name: 'empty', label: 'Empty' },
	{ $type: 'slider', id: 'stepped', name: 'stepped', label: 'Stepped', step: 15 },
];

export const stagedValues = {
	one: 2,
	many: [3, 1],
	team: 3,
	channel: 2,
	topics: [2, 1],
	volume: 4,
	count: 5,
};

export function renderStagedSsrHtml({ tags, readOnly }: { tags: 'own' | 'built-in'; readOnly: boolean }): string {
	const engine = tags === 'own' ? createAcmeEngine() : createBuiltInEngine();
	const config = engine.validateForm({
		id: 'staged',
		steps: [{ id: 'main', title: 'Main', elements: elements.map((element) => ({ ...element, readOnly })) }],
	});
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine, defaultValues: stagedValues }), { mode: 'hydrate' }),
	);
}
