import type { Meta, StoryObj } from '@storybook/react-vite';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { FormDebugger } from '@/debugger.js';
import { getEngine } from '@/stories/shared/form-builder.ui.js';
import { insuredSum, pensionQuote, yearsLeft } from '../../../../../test-utils/pension-quote.js';
import { StoryWrapper } from '@/stories/shared/story-wrapper.js';
import { derivedInvalidInputPlay, derivedResultsPlay } from './derivations.play.js';

const engine = getEngine().extend({ derivations: [yearsLeft, insuredSum] });

const meta = {
	component: FormRenderer,
	args: {
		engine,
		config: pensionQuote,
		children: <FormDebugger defaultOpen />,
	},
	parameters: {
		layout: 'padded',
		docs: {
			description: {
				component:
					'A form that lists derivations: the debugger shows each result with its status, never its value. Binding a result to a field is not available yet.',
			},
		},
	},
	decorators: [
		(Story) => (
			<StoryWrapper engine={engine}>
				<Story />
			</StoryWrapper>
		),
	],
	argTypes: {
		engine: { table: { disable: true } },
	},
} satisfies Meta<typeof FormRenderer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Typing an age and a salary takes both derivations from idle to ready, the second through the result of the first. */
export const PensionQuote: Story = {
	play: derivedResultsPlay,
};

/** Text that is not a whole number leaves the derivation idle with the path of the input the schema refused, and typing a good one recovers. */
export const InvalidInput: Story = {
	play: derivedInvalidInputPlay,
};
