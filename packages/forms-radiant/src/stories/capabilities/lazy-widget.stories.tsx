import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { ComboboxElementContract, type ElementBinding } from '@schema-engine/forms/default-elements';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { FormRendererElement } from '@/components/internals/form-renderer.script.js';
import { createRadiantFormEngine } from '@/registries/builder-registry.js';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration.js';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration.js';
import { COMBOBOX_TAG, FormCombobox } from '@/elements/inputs/form-combobox.view.js';
import { lazyRender } from '@/lib/lazy-element.js';
import { playSelectOption } from '@/stories/shared/play.js';
import { isStaticSsrPreview } from '@/stories/shared/storybook-ssr.js';

/** What the story knows of the chunk it holds back, which each render of the story makes anew. */
interface Chunk {
	requested: boolean;
	arrived: boolean;
}

/** How long the story holds the widget back, so the field is seen before its control: a slow network, made visible. */
const CHUNK_DELAY_MS = 1500;

let chunk: Chunk = { requested: false, arrived: false };

/**
 * An engine whose combobox is a lazy registration with its module held back for {@link CHUNK_DELAY_MS}.
 *
 * @remarks
 * Each render builds its own registration, which loads its module once, so a story that runs again in the same page
 * asks for the chunk again and its play has a first step of its own to check. Nothing in this file imports the module
 * that defines `se-combobox`, so the host is undefined until the first render loads it. A page that already showed
 * another combobox story has it defined, and then the control shows at once: reload the page to see the empty control.
 * The play asserts only what holds either way, and the loading state itself is held by
 * `test/components/lazy-render.browser.test.ts`.
 */
function createSlowEngine() {
	const state: Chunk = { requested: false, arrived: false };
	chunk = state;
	const SlowComboboxRegistration = {
		...ComboboxElementContract,
		render: lazyRender(
			COMBOBOX_TAG,
			async () => {
				state.requested = true;
				await new Promise((resolve) => setTimeout(resolve, CHUNK_DELAY_MS));
				const module = await import('@/elements/inputs/form-combobox.js');
				state.arrived = true;
				return module;
			},
			FormCombobox,
		),
	} satisfies ElementBinding<typeof ComboboxElementContract>;
	return createRadiantFormEngine({
		elements: [InputElementRegistration, SlowComboboxRegistration, SubmitButtonElementRegistration],
	});
}

const meta = {
	title: 'Capabilities/Lazy widget',
	component: FormRenderer,
	render: (args) => <FormRenderer {...args} engine={createSlowEngine()} />,
	args: {
		class: 'se-form-story--narrow',
		onSubmit: fn(),
		config: {
			id: 'lazy-widget',
			title: 'Profile',
			steps: [
				{
					id: 'profile',
					title: 'Profile',
					elements: [
						{ $type: 'input', id: 'name', name: 'name', label: 'Name' },
						{
							$type: 'combobox',
							id: 'language',
							name: 'language',
							label: 'Programming Language',
							placeholder: 'Search languages',
							options: [
								{ value: 'js', label: 'JavaScript' },
								{ value: 'ts', label: 'TypeScript' },
								{ value: 'rs', label: 'Rust' },
							],
						},
						{ $type: 'submit', id: 'save', name: 'save', label: 'Save' },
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
					'A combobox that loads on first use. The form renders its eager fields and the combobox field, label first, at once; the control appears in place when the combobox module arrives, here after a delay the story adds. `lazySchemaFormRegistrations` does the same for the combobox and seven other widgets.',
			},
		},
	},
} satisfies Meta<typeof FormRenderer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LoadsOnFirstUse: Story = {
	play: async ({ canvasElement, args, step }) => {
		if (isStaticSsrPreview(canvasElement)) return;
		const canvas = within(canvasElement);
		await step('Shows the eager fields and the combobox label at once, and asks for the widget', async () => {
			await expect(await canvas.findByRole('textbox', { name: /name/i })).toBeInTheDocument();
			await expect(canvas.getByText('Programming Language')).toBeInTheDocument();
			await waitFor(() => expect(chunk.requested).toBe(true));
		});
		await step('Shows the combobox once its chunk has arrived and chooses an option', async () => {
			await waitFor(() => expect(chunk.arrived).toBe(true), { timeout: CHUNK_DELAY_MS * 4 });
			await waitFor(() =>
				expect(canvas.getByRole('combobox', { name: /programming language/i })).toBeInTheDocument(),
			);
			await playSelectOption(canvasElement, /programming language/i, /typescript/i);
		});
		await step('Submits the chosen value', async () => {
			await userEvent.click(canvas.getByRole('button', { name: /save/i }));
			await waitFor(() => expect(args.onSubmit).toHaveBeenCalledWith({ language: 'ts' }, expect.anything()));
		});
	},
};
