import '@ecopages/radiant/client/install-hydrator';
import './layer-order.css';
import { afterEach, describe, expect, test } from 'vitest';
import { createRoot } from '@ecopages/jsx/client';
import type { FormConfigView } from '@schema-engine/forms';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import type { ConformanceMount } from '../../../../test-utils/renderer-conformance';
import { hostCascadeAcceptance } from '../../../../test-utils/host-cascade-acceptance';
import '@/styles/hosts.css';
import '@/elements/inputs/form-fieldset.css';

const engine = createRadiantFormEngine({ elements: [...schemaFormRegistrations] });
const input = (id: string) => ({ $type: 'input', id, name: id, label: id });

const mountRadiant: ConformanceMount = async ({ config }) => {
	const host = document.createElement('div');
	host.style.width = '800px';
	document.body.append(host);
	const root = createRoot(host);
	root.render(FormRenderer({ config: engine.validateForm(config), engine }));
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	return {
		host,
		cleanup: () => {
			root.unmount();
			host.remove();
		},
		update: async () => undefined,
	};
};

describe('Radiant fields under host rules', () => {
	hostCascadeAcceptance(mountRadiant);
});

/**
 * @remarks
 * The Radiant rules for the step grid and the fieldset sit in the theme's layer, where the theme's more specific rules
 * win; these tests fail when one of them sets the alignment, block margins or gap outside that layer.
 */
describe('the Radiant stylesheet leaves the grid config to the theme sheet', () => {
	let cleanup: (() => void) | undefined;
	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
	});
	const mount = async (config: FormConfigView) => {
		const view = await mountRadiant({ config });
		cleanup = view.cleanup;
		return view.host;
	};

	test('a step grid takes the alignment its config sets', async () => {
		const host = await mount({
			id: 'aligned',
			grid: { columns: 2, alignItems: 'center', alignContent: 'end' },
			steps: [{ id: 'main', title: 'Main', elements: [input('first')] }],
		});
		const grid = host.querySelector<HTMLElement>('.se-form-elements.se-grid')!;
		expect([getComputedStyle(grid).alignItems, getComputedStyle(grid).alignContent]).toEqual(['center', 'end']);
	});

	test('a fieldset takes the block margins its config sets, and a subgrid fieldset the column gap of its parent', async () => {
		const host = await mount({
			id: 'fieldsets',
			grid: { columns: 2, gapX: '24px' },
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{
							$type: 'fieldSet',
							id: 'spaced',
							name: 'spaced',
							legend: 'Spaced',
							grid: { marginBlockStart: '12px' },
							elements: [input('street')],
						},
						{
							$type: 'fieldSet',
							id: 'aligned',
							name: 'aligned',
							legend: 'Aligned',
							grid: { subgrid: true },
							elements: [input('city'), input('zip')],
						},
					],
				},
			],
		});
		const spaced = host.querySelector<HTMLElement>('.se-fieldset')!;
		expect(getComputedStyle(spaced).marginTop).toBe('12px');
		const field = (name: string) =>
			host.querySelector(`[name$="${name}"]`)!.closest('.se-grid-item')!.getBoundingClientRect();
		expect(field('zip').left - field('city').right).toBe(24);
	});
});
