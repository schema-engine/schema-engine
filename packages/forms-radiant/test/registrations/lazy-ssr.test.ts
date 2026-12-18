import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { expect, test, vi } from 'vitest';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { lazySchemaFormRegistrations, loadLazyElements } from '@/registrations/lazy';

/**
 * This file imports no module that defines the combobox host, which the eager registrations would: the lazy list
 * is the only way the widget can reach it.
 */
const comboboxConfig = {
	id: 'lazy-ssr',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'combobox',
					id: 'team',
					name: 'team',
					label: 'Team',
					options: [
						{ value: 'news', label: 'News' },
						{ value: 'support', label: 'Support' },
					],
					defaultValue: 'support',
				},
			],
		},
	],
};

function renderForm(): string {
	const engine = createRadiantFormEngine({ elements: lazySchemaFormRegistrations });
	const config = engine.validateForm(comboboxConfig);
	return withRadiantServerCustomElementRenderBridge(() =>
		renderToString(FormRenderer({ config, engine }), { mode: 'hydrate' }),
	);
}

test('a server render starts no load, and warns once that the widget is not loaded, so a server that forgot loadLazyElements hears of it', () => {
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

	renderForm();
	renderForm();

	expect(customElements.get('se-combobox')).toBeUndefined();
	expect(warn).toHaveBeenCalledOnce();
	expect(String(warn.mock.calls[0]?.[1])).toContain('loadLazyElements');
	expect(String(warn.mock.calls[0]?.[1])).toContain('se-combobox');
	warn.mockRestore();
});

test('a server render before the widget loads prints its host without the control, and the same render after loadLazyElements prints the control', async () => {
	const before = renderForm();
	expect(before).toMatch(/<se-combobox\b/);
	expect(before).not.toContain('<rui-combobox');

	await loadLazyElements(lazySchemaFormRegistrations);

	const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
	const after = renderForm();
	expect(warn).not.toHaveBeenCalled();
	warn.mockRestore();
	expect(after).toContain('<rui-combobox');
	expect(/<input[^>]*data-combobox-input="true"[^>]*>/.exec(after)?.[0]).toContain(' value="Support"');
});

test('loadLazyElements skips an eager registration', async () => {
	const [eager] = lazySchemaFormRegistrations;

	await expect(loadLazyElements([eager])).resolves.toBeUndefined();
});
