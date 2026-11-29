import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { fieldFormConfig, formRendererMeta } from '@/stories/shared/form-story.js';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { queryDeep } from '@/stories/shared/dom-utils.js';

import { isStaticSsrPreview } from '@/stories/shared/storybook-ssr.js';

const postcodeMask = '00000-0000';
const postcodePlaceholder = '90210-1234';

const meta = {
	...formRendererMeta,
	args: {
		config: fieldFormConfig('masked-input-postcode', 'Address', [
			{
				$type: 'masked-input',
				id: 'postcode',
				name: 'postcode',
				label: 'ZIP code',
				mask: postcodeMask,
				placeholder: postcodePlaceholder,
				inputMode: 'numeric',
				autoComplete: 'postal-code',
			},
		]),
	},
} satisfies Meta<typeof formRendererMeta.component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	play: async ({ canvasElement, step }) => {
		if (isStaticSsrPreview(canvasElement)) return;
		await step('Field is visible and formats the ZIP code', async () => {
			await waitFor(async () => {
				await expect(queryDeep(canvasElement, 'se-masked-input [data-ref="input"]')).toBeTruthy();
			});
			const input = queryDeep(canvasElement, '[data-ref="input"]') as HTMLInputElement | null;
			await expect(input).toBeTruthy();
			if (!input) return;
			await expect(input).toHaveAttribute('placeholder', postcodePlaceholder);
			await userEvent.click(input);
			await userEvent.clear(input);
			await userEvent.type(input, '902101234');
			await expect(input).toHaveValue(postcodePlaceholder);
		});
	},
};

export const CardNumber: Story = {
	args: {
		config: fieldFormConfig('masked-input-card', 'Card Number', [
			{
				$type: 'masked-input',
				id: 'cardNumber',
				name: 'cardNumber',
				label: 'Card Number',
				mask: '0000 0000 0000 0000',
				placeholder: '4242 4242 4242 4242',
				inputMode: 'numeric',
				autoComplete: 'cc-number',
			},
		]),
	},
	play: async ({ canvasElement, step }) => {
		if (isStaticSsrPreview(canvasElement)) return;
		await step('Card field is visible', async () => {
			await expect(within(canvasElement).getByPlaceholderText('4242 4242 4242 4242')).toBeInTheDocument();
		});
	},
};

export const ExpiryDate: Story = {
	args: {
		config: fieldFormConfig('masked-input-expiry', 'Expiry date', [
			{
				$type: 'masked-input',
				id: 'expiry',
				name: 'expiry',
				label: 'Expiry date',
				mask: '00/00',
				placeholder: 'MM/YY',
				inputMode: 'numeric',
				autoComplete: 'cc-exp',
			},
		]),
	},
	play: async ({ canvasElement, step }) => {
		if (isStaticSsrPreview(canvasElement)) return;
		await step('Expiry field adds the separator as you type', async () => {
			const input = within(canvasElement).getByPlaceholderText('MM/YY');
			await userEvent.type(input, '1228');
			await expect(input).toHaveValue('12/28');
		});
	},
};
