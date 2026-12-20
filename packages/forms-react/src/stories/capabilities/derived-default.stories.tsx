import { useCallback, useState, useSyncExternalStore } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { createFormEngine, type FormValues } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { FormEngineProvider } from '@/components/form-engine-provider.js';
import { useFormRuntime } from '@/hooks/use-form-context.js';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations.js';
import { insuredSum, pensionPlanConfig, yearsLeft } from '../../../../../test-utils/pension-quote.js';
import { derivedDefaultPlay } from './derived-default.play.js';

/** The fields the visitor has edited, and a button that gives the form its suggestions back. */
function Suggestions() {
	const { container } = useFormRuntime();
	const subscribe = useCallback((listener: () => void) => container.subscribe(listener), [container]);
	const edited = useSyncExternalStore(subscribe, () => Object.keys(container.getSnapshot().dirty).join(', '));
	return (
		<>
			<output data-testid="edited-fields">{`Edited: ${edited || 'nothing'}`}</output>
			<button type="button" onClick={() => container.reset()}>
				Reset
			</button>
		</>
	);
}

/** The pension plan, with the fields the visitor edited and what was last saved. */
function PensionPlanStory() {
	const [engine] = useState(() =>
		createFormEngine({ elements: schemaFormRegistrations, derivations: [yearsLeft, insuredSum] }),
	);
	const [config] = useState(pensionPlanConfig);
	const [saved, setSaved] = useState<FormValues>();
	return (
		<FormEngineProvider engine={engine}>
			<FormRenderer engine={engine} config={config} onSubmit={setSaved}>
				<Suggestions />
			</FormRenderer>
			<output data-testid="saved-values">{saved ? `Saved: ${JSON.stringify(saved)}` : 'Not saved'}</output>
		</FormEngineProvider>
	);
}

const meta = {
	component: PensionPlanStory,
	parameters: {
		layout: 'padded',
		docs: {
			description: {
				component:
					'Two fields whose default is the result of a derivation. The years to work follow the age until the visitor edits them; the insured sum is read-only, so it always follows, and both are submitted. The line under the form lists the fields the visitor edited, and Reset gives the form its suggestions back.',
			},
		},
	},
} satisfies Meta<typeof PensionPlanStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The suggestion follows the age, stays once edited, is submitted with the read-only sum, and Reset brings the latest one back. */
export const PrefilledUntilEdited: Story = {
	play: derivedDefaultPlay,
};
