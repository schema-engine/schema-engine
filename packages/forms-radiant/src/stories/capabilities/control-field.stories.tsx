import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { createRadiantFormEngine } from '@/registries/builder-registry.js';
import { schemaFormRegistrations } from '@/registrations/index.js';
import { fieldFormConfig, formRendererMeta } from '@/stories/shared/form-story.js';
import { clickSubmit, playSelectOption } from '@/stories/shared/play.js';
import { isStaticSsrPreview } from '@/stories/shared/storybook-ssr.js';
import { controlFieldRegistrations } from './control-field-elements.js';

const engine = createRadiantFormEngine({ elements: [...schemaFormRegistrations, ...controlFieldRegistrations] });

const ratings = [
	{ value: 1, label: 'Poor' },
	{ value: 2, label: 'Good' },
	{ value: 3, label: 'Great' },
];

const meta = {
	...formRendererMeta,
	args: {
		engine,
		onSubmit: fn(),
		config: fieldFormConfig('control-field', 'Your own markup around built-in controls', [
			{ $type: 'select', id: 'service', name: 'service', label: 'Service', options: ratings },
			{ $type: 'select', id: 'topics', name: 'topics', label: 'Topics', options: ratings, multiple: true },
			{ $type: 'radio', id: 'food', name: 'food', label: 'Food', options: ratings },
			{ $type: 'slider', id: 'score', name: 'score', label: 'Score', max: 10, defaultValue: 4 },
			{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
		]),
	},
	render: (args) => <FormRenderer {...args} />,
} satisfies Meta<typeof formRendererMeta.component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	play: async ({ args, canvasElement, step }) => {
		if (isStaticSsrPreview(canvasElement)) return;
		const canvas = within(canvasElement);
		await step('Each control takes a choice', async () => {
			await waitFor(() => canvas.getByRole('combobox', { name: /service/i }));
			await playSelectOption(canvasElement, /service/i, /good/i);
			await playSelectOption(canvasElement, /topics/i, /great/i);
			await userEvent.keyboard('{Escape}');
			await userEvent.click(within(canvas.getByRole('radiogroup', { name: /food/i })).getByText('Great'));
			canvas.getByRole('slider').focus();
			await userEvent.keyboard('{ArrowRight}');
			await waitFor(() => expect(canvasElement.querySelector('output')).toHaveTextContent('5'));
		});
		await step('The form is sent with the numbers the options declare', async () => {
			await clickSubmit(canvasElement, /send/i);
			await waitFor(() =>
				expect(args.onSubmit).toHaveBeenCalledWith(
					{ service: 2, topics: [3], food: 3, score: 5 },
					expect.anything(),
				),
			);
		});
	},
};
