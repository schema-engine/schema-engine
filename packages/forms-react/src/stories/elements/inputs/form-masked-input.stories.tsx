import type { Meta, StoryObj } from '@storybook/react-vite';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { StoryWrapper } from '@/stories/shared/story-wrapper.js';
import { defineStoryForm, getEngine, ValidationPresets } from '@/stories/shared/form-builder.ui.js';

const baseUIEngine = getEngine();

const meta = {
	component: FormRenderer,
	args: {
		engine: baseUIEngine,
	},
	parameters: {
		layout: 'padded',
		docs: {
			description: {
				component:
					'Masked text input for fixed-width codes such as card numbers, card expiry and postcodes. Use phone-input for phone numbers and input with validation for values of varying length, such as an IBAN.',
			},
		},
	},
	decorators: [
		(Story) => (
			<StoryWrapper engine={baseUIEngine}>
				<Story />
			</StoryWrapper>
		),
	],
	argTypes: {
		engine: { table: { disable: true } },
		config: {
			control: 'object',
			description: 'Form configuration with masked-input element',
		},
	},
} satisfies Meta<typeof FormRenderer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Postcode: Story = {
	args: {
		config: defineStoryForm({
			id: 'masked-input-postcode',
			title: 'Delivery address',
			steps: [
				{
					id: 'step-1',
					title: 'Address',
					elements: [
						{
							$type: 'masked-input',
							id: 'postcode',
							name: 'postcode',
							label: 'ZIP code',
							mask: '00000-0000',
							placeholder: '90210-1234',
							description: 'Enter the ZIP+4 code',
							inputMode: 'numeric',
							autoComplete: 'postal-code',
						},
					],
				},
			],
		}),
	},
};

export const CardNumber: Story = {
	args: {
		config: defineStoryForm({
			id: 'masked-input-card',
			title: 'Card number',
			steps: [
				{
					id: 'step-1',
					title: 'Payment',
					elements: [
						{
							$type: 'masked-input',
							id: 'cardNumber',
							name: 'cardNumber',
							label: 'Card number',
							mask: '0000 0000 0000 0000',
							placeholder: '4242 4242 4242 4242',
							inputMode: 'numeric',
							autoComplete: 'cc-number',
						},
					],
				},
			],
		}),
	},
};

export const ExpiryDate: Story = {
	args: {
		config: defineStoryForm({
			id: 'masked-input-expiry',
			title: 'Expiry date',
			steps: [
				{
					id: 'step-1',
					title: 'Payment',
					elements: [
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
					],
				},
			],
		}),
	},
};

export const WithValidation: Story = {
	args: {
		config: defineStoryForm({
			id: 'masked-input-validation',
			title: 'Delivery address with validation',
			steps: [
				{
					id: 'step-1',
					title: 'Address',
					elements: [
						{
							$type: 'masked-input',
							id: 'postcode',
							name: 'postcode',
							label: 'ZIP code',
							mask: '00000-0000',
							placeholder: '90210-1234',
							description: 'Required for delivery',
							rules: [
								ValidationPresets.string.required('ZIP code is required'),
								ValidationPresets.string.minLength(10, 'Enter a complete ZIP+4 code'),
							],
						},
						{ $type: 'submit', id: 'submit', label: 'Save address', name: 'submit' },
					],
				},
			],
		}),
	},
};

export const PaymentDetails: Story = {
	args: {
		config: defineStoryForm({
			id: 'masked-input-payment',
			title: 'Payment details',
			description: 'Card details are formatted as you type',
			steps: [
				{
					id: 'step-1',
					title: 'Card',
					elements: [
						{
							$type: 'input',
							id: 'cardholder',
							name: 'cardholder',
							label: 'Cardholder name',
							placeholder: 'Jane Doe',
							inputType: 'text',
							rules: [ValidationPresets.string.required('Name is required')],
						},
						{
							$type: 'masked-input',
							id: 'cardNumber',
							name: 'cardNumber',
							label: 'Card number',
							mask: '0000 0000 0000 0000',
							placeholder: '4242 4242 4242 4242',
							inputMode: 'numeric',
							autoComplete: 'cc-number',
							rules: [
								ValidationPresets.string.required('Card number is required'),
								ValidationPresets.string.minLength(19, 'Enter a complete card number'),
							],
						},
						{
							$type: 'masked-input',
							id: 'expiry',
							name: 'expiry',
							label: 'Expiry date',
							mask: '00/00',
							placeholder: 'MM/YY',
							inputMode: 'numeric',
							autoComplete: 'cc-exp',
							rules: [ValidationPresets.string.required('Expiry date is required')],
						},
						{
							$type: 'masked-input',
							id: 'cvc',
							name: 'cvc',
							label: 'CVC',
							mask: '000',
							placeholder: '123',
							inputMode: 'numeric',
							autoComplete: 'cc-csc',
							rules: [ValidationPresets.string.required('CVC is required')],
						},
						{ $type: 'submit', id: 'submit', label: 'Pay now', name: 'submit' },
					],
				},
			],
		}),
	},
};
