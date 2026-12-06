import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { FormTemplates } from '@/stories/shared/sample-forms.js';
import { formRendererMeta } from '@/stories/shared/form-story.js';
import { recipeStoryMeta } from './shared/recipe-story.js';

const meta = {
	...recipeStoryMeta({
		layout: 'padded',
		description:
			'Multi-step `wizard` recipe — horizontal step indicators in a stack shell, frameless until `view.shell.appearance.surface` is picked. Configure progress display via `view.progress`.',
	}),
	title: 'Recipes/Wizard',
	argTypes: {
		engine: { table: { disable: true } },
		config: {
			control: 'object',
			description: 'Form config with `view.$type: "wizard"`',
		},
	},
} satisfies Meta<typeof formRendererMeta.component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: {
		config: {
			...FormTemplates.registrationForm,
			view: {
				$type: 'wizard',
				progress: { showStepNumbers: true, showStepTitles: true, showStepDescriptions: false },
			},
		},
	},
};

export const WithDescriptions: Story = {
	args: {
		config: {
			...FormTemplates.registrationForm,
			view: {
				$type: 'wizard',
				progress: { showStepNumbers: true, showStepTitles: true, showStepDescriptions: true },
			},
		},
	},
};

export const NumbersOnly: Story = {
	args: {
		config: {
			...FormTemplates.registrationForm,
			view: {
				$type: 'wizard',
				progress: { showStepNumbers: true, showStepTitles: false, showStepDescriptions: false },
			},
		},
	},
};
