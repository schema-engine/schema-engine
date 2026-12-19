import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { createRadiantFormEngine } from '@/registries/builder-registry.js';
import { schemaFormRegistrations } from '@/registrations/index.js';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { FormRendererElement } from '@/components/internals/form-renderer.script.js';
import { queryDeep } from '@/stories/shared/dom-utils.js';
import { insuredSum, pensionPlanConfig, yearsLeft } from '../../../../../test-utils/pension-quote.js';
import { SuggestionControls } from './derived-default.demo.js';
import { derivedDefaultPlay } from './derived-default.play.js';

/** The pension plan, with the fields the visitor edited and what was last saved. */
function renderPensionPlan() {
	const engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
		derivations: [yearsLeft, insuredSum],
	});
	return (
		<>
			<FormRenderer
				class="se-form-story--narrow"
				engine={engine}
				config={pensionPlanConfig()}
				onSubmit={(values) => {
					const line = queryDeep(document, '[data-testid="saved-values"]');
					if (line) line.textContent = `Saved: ${JSON.stringify(values)}`;
				}}
			>
				<SuggestionControls />
			</FormRenderer>
			<output data-testid="saved-values">Not saved</output>
		</>
	);
}

const meta = {
	component: renderPensionPlan,
	parameters: {
		layout: 'padded',
		radiant: { element: FormRendererElement },
		docs: {
			description: {
				component:
					'Two fields whose default is the result of a derivation. The years to work follow the age until the visitor edits them; the insured sum is read-only, so it always follows, and both are submitted. The line under the form lists the fields the visitor edited, and Reset gives the form its suggestions back.',
			},
		},
	},
} satisfies Meta<typeof renderPensionPlan>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The suggestion follows the age, stays once edited, is submitted with the read-only sum, and Reset brings the latest one back. */
export const PrefilledUntilEdited: Story = {
	play: derivedDefaultPlay,
};
