import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { describeFieldDescription } from '../../../../test-utils/field-description-acceptance';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

/**
 * The Radix port ships its own combobox and number field primitives, over the shared elements.
 *
 * @remarks The config alias resolves both primitives to the Base UI port, whose export names the Radix ones share, and `@/components/ui/command` to a stub that does not filter, so a browser-mode `vi.mock` stands in for each, as in the Radix combobox test.
 */
vi.mock(
	'@/components/ui/schema-engine/components/combobox',
	async () => await import('../../../../registry/radix/primitives/combobox'),
);
vi.mock(
	'@/components/ui/schema-engine/components/number-field',
	async () => await import('../../../../registry/radix/primitives/number-field'),
);
/** The chips' box anchors the popup with Radix's own `popover`. */
vi.mock('@/components/ui/popover', () => import('../../../../registry/radix/ui-stubs/popover'));
vi.mock('@/components/ui/command', async () => {
	const { Command } = await import('cmdk');
	return {
		Command,
		CommandInput: Command.Input,
		CommandList: Command.List,
		CommandEmpty: Command.Empty,
		CommandGroup: Command.Group,
		CommandItem: Command.Item,
	};
});

const engine = createFormEngine({ elements: schemaFormRegistrations });

describeFieldDescription(
	'Forms React, Radix port',
	async (config) => {
		const probed: Partial<FormStateContextValue> = {};
		function Probe() {
			Object.assign(probed, useFormStateContext());
			return null;
		}
		const view = render(
			<FormRenderer config={engine.validateForm(config)} engine={engine}>
				<Probe />
			</FormRenderer>,
		);
		if (!probed.container) throw new Error('The form did not mount.');
		return { container: probed.container, cleanup: view.unmount };
	},
	{ only: ['combobox', 'number'] },
);
