import type { Meta, StoryObj } from '@storybook/react-vite';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { StoryWrapper } from '@/stories/shared/story-wrapper.js';
import { openPopupPlay } from '@/stories/shared/open-popup.play.js';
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
					'International phone number input with country selection. Non-empty values are stored in E.164 format and validated with libphonenumber-js, so a country prefix alone is invalid.',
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
			description: 'Form configuration with phone input element',
		},
	},
} satisfies Meta<typeof FormRenderer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: {
		config: defineStoryForm({
			id: 'phone-input-default',
			title: 'Phone Number Input',
			steps: [
				{
					id: 'step-1',
					title: 'Contact Information',
					elements: [
						{
							$type: 'phone-input',
							id: 'phone',
							name: 'phone',
							label: 'Phone Number',
							placeholder: '(202) 555-0123',
							defaultCountry: 'US',
						},
					],
				},
			],
		}),
	},
};

export const International: Story = {
	args: {
		config: defineStoryForm({
			id: 'phone-input-international',
			title: 'International Phone Number',
			steps: [
				{
					id: 'step-1',
					title: 'Contact Details',
					elements: [
						{
							$type: 'phone-input',
							id: 'internationalPhone',
							name: 'internationalPhone',
							label: 'International Phone',
							placeholder: '+1 202 555 0123',
							description: 'Phone number with country code',
							international: true,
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
			id: 'phone-input-validation',
			title: 'Phone Number with Validation',
			steps: [
				{
					id: 'step-1',
					title: 'Contact Form',
					elements: [
						{
							$type: 'phone-input',
							id: 'phone',
							name: 'phone',
							label: 'Phone Number',
							placeholder: 'Enter your phone number',
							defaultCountry: 'US',
							description: 'Enter a complete phone number',
							rules: [ValidationPresets.string.required('Phone number is required')],
						},
						{ $type: 'submit', id: 'submit', label: 'Submit', name: 'submit' },
					],
				},
			],
		}),
	},
};

export const DifferentCountries: Story = {
	args: {
		config: defineStoryForm({
			id: 'phone-input-countries',
			title: 'Phone Numbers from Different Countries',
			steps: [
				{
					id: 'step-1',
					title: 'Multi-Country Form',
					elements: [
						{
							$type: 'phone-input',
							id: 'usPhone',
							name: 'usPhone',
							label: 'US Phone Number',
							placeholder: '(555) 123-4567',
							defaultCountry: 'US',
						},
						{
							$type: 'phone-input',
							id: 'ukPhone',
							name: 'ukPhone',
							label: 'UK Phone Number',
							placeholder: '7700 900000',
							defaultCountry: 'GB',
						},
						{
							$type: 'phone-input',
							id: 'italyPhone',
							name: 'italyPhone',
							label: 'Italy Phone Number',
							placeholder: '312 345 6789',
							defaultCountry: 'IT',
						},
						{
							$type: 'phone-input',
							id: 'japanPhone',
							name: 'japanPhone',
							label: 'Japan Phone Number',
							placeholder: '90-1234-5678',
							defaultCountry: 'JP',
						},
					],
				},
			],
		}),
	},
};

export const RequiredField: Story = {
	args: {
		config: defineStoryForm({
			id: 'phone-input-required',
			title: 'Required Phone Input',
			steps: [
				{
					id: 'step-1',
					title: 'Contact Information',
					elements: [
						{
							$type: 'phone-input',
							id: 'requiredPhone',
							name: 'requiredPhone',
							label: 'Phone Number',
							placeholder: 'Enter your phone number',
							defaultCountry: 'US',
							description: 'This field is required',
							rules: [ValidationPresets.string.required('Please provide a phone number')],
						},
						{ $type: 'submit', id: 'submit', label: 'Continue', name: 'submit' },
					],
				},
			],
		}),
	},
};

export const ContactForm: Story = {
	args: {
		config: defineStoryForm({
			id: 'phone-input-contact-form',
			title: 'Complete Contact Form',
			description: 'Fill in your contact details',
			steps: [
				{
					id: 'step-1',
					title: 'Personal Information',
					elements: [
						{
							$type: 'input',
							id: 'name',
							name: 'name',
							label: 'Full Name',
							placeholder: 'John Doe',
							inputType: 'text',
							rules: [ValidationPresets.string.required()],
						},
						{
							$type: 'input',
							id: 'email',
							name: 'email',
							label: 'Email Address',
							placeholder: 'john@example.com',
							inputType: 'email',
							rules: [ValidationPresets.string.required(), ValidationPresets.string.email()],
						},
						{
							$type: 'phone-input',
							id: 'phone',
							name: 'phone',
							label: 'Phone Number',
							placeholder: 'Enter phone number',
							defaultCountry: 'US',
							description: 'We will use this for important updates',
							rules: [ValidationPresets.string.required('Phone number is required')],
						},
						{
							$type: 'phone-input',
							id: 'alternatePhone',
							name: 'alternatePhone',
							label: 'Alternate Phone (Optional)',
							placeholder: 'Enter alternate phone number',
							defaultCountry: 'US',
						},
						{ $type: 'submit', id: 'submit', label: 'Submit Contact Info', name: 'submit' },
					],
				},
			],
		}),
	},
};

export const Disabled: Story = {
	args: {
		config: defineStoryForm({
			id: 'phone-input-disabled',
			title: 'Disabled Phone Input',
			description: 'Examples of disabled phone inputs',
			steps: [
				{
					id: 'step-1',
					title: 'Account Information',
					elements: [
						{
							$type: 'phone-input',
							id: 'disabledEmpty',
							name: 'disabledEmpty',
							label: 'Disabled phone input',
							placeholder: 'Cannot edit',
							defaultCountry: 'US',
							disabled: true,
						},
						{
							$type: 'phone-input',
							id: 'disabledWithValue',
							name: 'disabledWithValue',
							label: 'Verified Phone Number',
							defaultCountry: 'US',
							disabled: true,
							defaultValue: '+15551234567',
							description: 'This phone number has been verified',
						},
					],
				},
			],
		}),
	},
};

export const MixedStates: Story = {
	args: {
		config: defineStoryForm({
			id: 'phone-input-mixed',
			title: 'Mixed Phone Input States',
			description: 'Combination of enabled and disabled phone inputs',
			steps: [
				{
					id: 'step-1',
					title: 'Update Contact Details',
					elements: [
						{
							$type: 'phone-input',
							id: 'primaryPhone',
							name: 'primaryPhone',
							label: 'Primary Phone',
							defaultCountry: 'US',
							disabled: true,
							defaultValue: '+15551234567',
							description: 'Primary phone cannot be changed here',
						},
						{
							$type: 'phone-input',
							id: 'mobilePhone',
							name: 'mobilePhone',
							label: 'Mobile Phone',
							placeholder: 'Enter mobile number',
							defaultCountry: 'US',
							rules: [ValidationPresets.string.required()],
						},
						{
							$type: 'phone-input',
							id: 'workPhone',
							name: 'workPhone',
							label: 'Work Phone (Optional)',
							placeholder: 'Enter work number',
							defaultCountry: 'US',
						},
						{ $type: 'submit', id: 'submit', label: 'Update Phone Numbers', name: 'submit' },
					],
				},
			],
		}),
	},
};

export const OpenCountryList: Story = {
	args: Default.args,
	play: openPopupPlay(/^Phone number country/),
};
