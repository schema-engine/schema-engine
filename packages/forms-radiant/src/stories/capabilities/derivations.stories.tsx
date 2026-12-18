import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { FormDebugger } from '@/debugger.js';
import { getEngine } from '@/stories/shared/form-builder.js';
import { formRendererMeta } from '@/stories/shared/form-story.js';
import { insuredSum, pensionQuote, yearsLeft } from '../../../../../test-utils/pension-quote.js';
import { derivedInvalidInputPlay, derivedResultsPlay } from './derivations.play.js';

const meta = {
	...formRendererMeta,
	args: {
		...formRendererMeta.args,
		engine: getEngine().extend({ derivations: [yearsLeft, insuredSum] }),
		config: pensionQuote,
		children: <FormDebugger defaultOpen />,
	},
	parameters: {
		...formRendererMeta.parameters,
		docs: {
			description: {
				component:
					'A form that lists derivations: the debugger shows each result with its status, never its value. Binding a result to a field is not available yet.',
			},
		},
	},
} satisfies Meta<typeof formRendererMeta.component>;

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
