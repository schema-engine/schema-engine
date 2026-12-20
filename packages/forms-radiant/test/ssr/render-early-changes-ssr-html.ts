import { jsx } from '@ecopages/jsx';
import { renderToString } from '@ecopages/jsx/server';
import { RuiInput } from '@ecopages/radiant-ui/input';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormField } from '@/elements/form-field';
import { createEarlyChangesEngine } from './early-changes-engine';

await import('@/components/form-instance.script');

/**
 * A form with what a change made before the engine can meet: a read-only field, a derived default, an action, and a
 * field of the app that names a row the list does not have.
 */
export function renderEarlyChangesSsrHtml(): string {
	const engine = createEarlyChangesEngine();
	const config = engine.validateForm({
		id: 'early-changes-ssr',
		derivations: [{ $type: 'years-left', id: 'years', inputs: { age: 'age' } }],
		actions: [{ id: 'track', $type: 'track' }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'name', name: 'name', label: 'Name', defaultValue: 'Ada' },
					{
						$type: 'checkbox',
						id: 'consent',
						name: 'consent',
						label: 'Consent',
						defaultValue: false,
						readOnly: true,
					},
					{
						$type: 'arrayElements',
						id: 'contacts',
						name: 'contacts',
						label: 'Contacts',
						minItems: 1,
						elements: [{ $type: 'input', id: 'role', name: 'role', label: 'Role' }],
					},
					{ $type: 'number', id: 'age', name: 'age', label: 'Age', defaultValue: 40 },
					{
						$type: 'number',
						id: 'years',
						name: 'years',
						label: 'Years left',
						defaultValue: { $from: 'years' },
					},
				],
			},
		],
	});
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(
			FormRenderer({
				config,
				engine,
				children: [jsx(FormField, { children: jsx(RuiInput, { name: 'contacts.5.role' }) })],
			}),
			{ mode: 'hydrate' },
		),
	);
}
