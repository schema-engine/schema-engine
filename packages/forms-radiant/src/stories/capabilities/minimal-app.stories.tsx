import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { FormRendererElement } from '@/components/internals/form-renderer.script.js';
import { createRadiantFormEngine } from '@/registries/builder-registry.js';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration.js';
import { SelectElementRegistration } from '@/elements/inputs/form-select.registration.js';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration.js';
import { playSelectOption } from '@/stories/shared/play.js';
import { isStaticSsrPreview } from '@/stories/shared/storybook-ssr.js';

/**
 * The smallest Radiant app: the factory and the renderer from the root, and the three registrations the form uses,
 * each from its own module, so nothing else is imported.
 */
const engine = createRadiantFormEngine({
	elements: [InputElementRegistration, SelectElementRegistration, SubmitButtonElementRegistration],
});

const meta = {
	title: 'Capabilities/Minimal app',
	component: FormRenderer,
	render: (args) => <FormRenderer {...args} engine={engine} />,
	args: {
		class: 'se-form-story--narrow',
		onSubmit: fn(),
		config: {
			id: 'minimal-app',
			title: 'Contact',
			steps: [
				{
					id: 'details',
					title: 'Contact',
					elements: [
						{
							$type: 'input',
							id: 'name',
							name: 'name',
							label: 'Name',
							rules: [{ $type: 'required', message: 'Enter your name' }],
						},
						{
							$type: 'select',
							id: 'topic',
							name: 'topic',
							label: 'Topic',
							placeholder: 'Choose a topic',
							options: [
								{ value: 'sales', label: 'Sales' },
								{ value: 'support', label: 'Support' },
							],
						},
						{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
					],
				},
			],
		},
	},
	argTypes: {
		engine: { table: { disable: true } },
		onSubmit: { table: { disable: true } },
	},
	parameters: {
		layout: 'padded',
		radiant: { element: FormRendererElement },
		docs: {
			description: {
				component:
					'A form of a text input, a select and a submit button, with an engine of those three registrations. An app like this bundles only those widgets: `check:dist-bundle` holds its size to a budget.',
			},
		},
	},
} satisfies Meta<typeof FormRenderer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	play: async ({ canvasElement, args, step }) => {
		if (isStaticSsrPreview(canvasElement)) return;
		const canvas = within(canvasElement);
		await step('Fills the text input and chooses an option', async () => {
			await userEvent.type(await canvas.findByRole('textbox', { name: /name/i }), 'Ada');
			await playSelectOption(canvasElement, /topic/i, /support/i);
		});
		await step('Submits the values', async () => {
			await userEvent.click(canvas.getByRole('button', { name: /send/i }));
			await waitFor(() =>
				expect(args.onSubmit).toHaveBeenCalledWith({ name: 'Ada', topic: 'support' }, expect.anything()),
			);
		});
	},
};

export const RequiredName: Story = {
	play: async ({ canvasElement, args, step }) => {
		if (isStaticSsrPreview(canvasElement)) return;
		await step('Refuses to submit without a name', async () => {
			const canvas = within(canvasElement);
			await userEvent.click(await canvas.findByRole('button', { name: /send/i }));
			await expect(await canvas.findByText('Enter your name')).toBeVisible();
			await expect(args.onSubmit).not.toHaveBeenCalled();
		});
	},
};
