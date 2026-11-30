import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { renderToString } from '@ecopages/jsx/server';
import { FormInstance } from '@/components/form-instance';
import { createHydrationEngine } from './hydration-engine';

await import('@/components/form-instance.script');

export function renderHydrationHtml(): string {
	return withRadiantServerCustomElementRenderBridge(() => {
		const engine = createHydrationEngine();
		const rules = [{ $type: 'relate', fields: ['password'], assert: 'allEqual', message: 'Must match password' }];
		const config = engine.validateForm({
			id: 'hydration',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{ $type: 'textarea', id: 'street', name: 'address.street' },
						{ $type: 'textarea', id: 'confirm', name: 'confirm', rules },
						{ $type: 'select', id: 'choice', name: 'choice', options: [{ value: 'x', label: 'X' }], rules },
						{ $type: 'checkbox', id: 'accepted', name: 'accepted', rules },
						{ $type: 'slider', id: 'amount', name: 'amount', rules },
						{ $type: 'input', id: 'contact', name: 'contact' },
						{ $type: 'masked-input', id: 'phone', name: 'phone', mask: '+00000000000' },
						{
							$type: 'input',
							id: 'vat',
							name: 'vat',
							constraints: [{ field: 'contact', operator: 'equals', value: 'show', $type: 'show' }],
						},
					],
				},
			],
		});
		return renderToString(FormInstance({ config, engine }), { mode: 'hydrate' });
	});
}
