import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import { defineInputContract } from './define-contract.js';

export const PhoneInputFieldExtensionSchema = z.object({
	/**
	 * The region the widget starts on, as a region code in the style of `libphonenumber-js` (ISO 3166-1 alpha-2,
	 * such as `'DE'`).
	 *
	 * @remarks
	 * An open string: forms does not check it and holds no region list; only the widget reads it. A form builder
	 * that offers a choice of regions takes the list from `libphonenumber-js`, with `getCountries()` for the codes
	 * and `getCountryCallingCode(code)` for each calling code.
	 */
	defaultCountry: z.optional(z.string()),
	/**
	 * Whether the widget shows the number in international format, with the calling code (`+49 30 123456`), rather
	 * than in the region's national format.
	 *
	 * @remarks Display only: the value is the E.164 number either way, and forms does not read it.
	 */
	international: z.optional(z.boolean()),
});

export const PhoneInputFieldSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('phone-input'),
	...PhoneInputFieldExtensionSchema.shape,
});

/** Serializable input accepted by the phone-input registration. */
export type PhoneInputFieldConfig = z.input<typeof PhoneInputFieldSchema>;

/** The phone-input configuration after validation, which its render function receives. */
export type PhoneInputFieldOutput = z.output<typeof PhoneInputFieldSchema>;

export const phoneInputFieldExample: PhoneInputFieldConfig = {
	$type: 'phone-input',
	name: 'phoneNumber',
	label: 'Phone Number',
	description: 'Enter your phone number',
	defaultCountry: 'US',
	placeholder: 'Enter phone number',
};

/** The value a phone field writes: the number as text. */
export const phoneInputFieldValue = () => z.string();

/**
 * The contract of the `phone-input` element: what every renderer of it agrees on.
 *
 * @remarks
 * The core `phone` rule (E.164 shape) is its default rule through the rule's `defaultFor`, so every `phone-input`
 * checks it on the server and in the browser with or without a widget; an optional field left empty passes. A `phone`
 * rule on the element stands in for the default, and a host's `phone` registration replaces the core one.
 */
export const PhoneInputElementContract = defineInputContract({
	$type: 'phone-input',
	appearanceAxes: ['size'],
	schema: PhoneInputFieldSchema,
	value: phoneInputFieldValue,
	metadata: {
		name: 'Phone Input',
		description: 'International phone number input with country selection',
		category: 'input',
	},
});
