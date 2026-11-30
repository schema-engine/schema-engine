import * as z from 'zod/mini';
import type { CountryCode } from 'libphonenumber-js';
import { PhoneRuleSchema, type PhoneRule, type ValidationRegistration } from '@schema-engine/forms';

export type LibPhoneNumber = typeof import('libphonenumber-js');

export type PhoneCountryOption = {
	code: CountryCode;
	name: string;
	callingCode: string;
};

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

let phoneLoader: Promise<LibPhoneNumber> | undefined;
let cachedCountries: PhoneCountryOption[] | undefined;

/** Loads `libphonenumber-js` the first time it is needed and keeps it. */
export function loadLibphonenumber() {
	phoneLoader ??= import('libphonenumber-js');
	return phoneLoader;
}

/**
 * Resolves the active country from a selection value, falling back when unsupported.
 * @remarks `RuiSelect` is a multi-value control, so its `value` is a `string[]`
 * even in single-selection mode. Passing that array to libphonenumber-js throws
 * `Invalid second argument`, so it is normalized to its first entry here.
 */
export function resolvePhoneCountry(
	lib: LibPhoneNumber,
	code: string | readonly string[] | undefined,
	fallback: CountryCode = 'US',
): CountryCode {
	const candidate = Array.isArray(code) ? code[0] : code;
	if (typeof candidate === 'string' && candidate && lib.isSupportedCountry(candidate)) {
		return candidate;
	}
	return fallback;
}

export function listPhoneCountries(lib: LibPhoneNumber): PhoneCountryOption[] {
	if (cachedCountries) {
		return cachedCountries;
	}

	cachedCountries = lib
		.getCountries()
		.map((code) => ({
			code,
			name: regionNames.of(code) ?? code,
			callingCode: lib.getCountryCallingCode(code),
		}))
		.sort((left, right) => left.name.localeCompare(right.name));

	return cachedCountries;
}

export function formatPhoneInputValue(
	lib: LibPhoneNumber,
	input: string,
	country: CountryCode,
	international: boolean,
) {
	const incomplete = lib.parseIncompletePhoneNumber(input);
	if (!incomplete) {
		return '';
	}

	if (international) {
		const withPlus = incomplete.startsWith('+')
			? incomplete
			: `+${lib.getCountryCallingCode(country)}${incomplete}`;
		return lib.formatIncompletePhoneNumber(withPlus);
	}

	if (incomplete.startsWith('+')) {
		const prefix = `+${lib.getCountryCallingCode(country)}`;
		const hasCallingCode = incomplete === prefix || incomplete.startsWith(prefix);
		const national = hasCallingCode ? incomplete.slice(prefix.length) : '';

		if (hasCallingCode && national) {
			return lib.formatIncompletePhoneNumber(national, country);
		}

		return incomplete;
	}

	return lib.formatIncompletePhoneNumber(incomplete, country);
}

export function phoneInputToE164(lib: LibPhoneNumber, input: string, country: CountryCode) {
	const parsed = lib.parsePhoneNumberFromString(input, country);
	if (parsed?.number) {
		return parsed.number;
	}

	const incomplete = lib.parseIncompletePhoneNumber(input);
	if (!incomplete) {
		return '';
	}
	if (incomplete.startsWith('+')) {
		return incomplete;
	}
	return `+${lib.getCountryCallingCode(country)}${incomplete}`;
}

export function hydratePhoneValue(
	lib: LibPhoneNumber,
	value: string | undefined,
	fallbackCountry: CountryCode,
	international = false,
) {
	if (!value) {
		return { country: fallbackCountry, display: '', e164: '' };
	}

	const parsed = lib.parsePhoneNumberFromString(value, fallbackCountry);
	const country = parsed?.country ?? detectCountryFromInput(lib, value, fallbackCountry);

	return {
		country,
		display: formatPhoneInputValue(lib, value, country, international),
		e164: parsed?.number ?? lib.parseIncompletePhoneNumber(value),
	};
}

type PhoneMetadataBag = {
	metadata?: {
		country_calling_codes?: Record<string, CountryCode[]>;
	};
};

function countryForCallingCode(lib: LibPhoneNumber, callingCode: string): CountryCode | undefined {
	const metadata = new lib.Metadata() as PhoneMetadataBag;
	const country = metadata.metadata?.country_calling_codes?.[callingCode]?.[0];
	if (country && lib.isSupportedCountry(country)) {
		return country;
	}
	return undefined;
}

export function detectCountryFromInput(lib: LibPhoneNumber, input: string, fallback: CountryCode): CountryCode {
	const incomplete = lib.parseIncompletePhoneNumber(input);
	if (!incomplete?.startsWith('+')) {
		return fallback;
	}

	const asYouType = new lib.AsYouType();
	asYouType.input(incomplete);

	const fromFormatter = asYouType.getCountry();
	if (fromFormatter && lib.isSupportedCountry(fromFormatter)) {
		return fromFormatter;
	}

	const parsed = lib.parsePhoneNumberFromString(incomplete);
	if (parsed?.country && lib.isSupportedCountry(parsed.country)) {
		return parsed.country;
	}

	const callingCode = asYouType.getCallingCode() ?? parsed?.countryCallingCode;
	if (!callingCode) {
		return fallback;
	}

	return countryForCallingCode(lib, callingCode) ?? fallback;
}

/**
 * Creates an asynchronous validator that loads phone metadata only when validation runs.
 */
function createPhoneValidationSchema(rule: PhoneRule): z.ZodMiniType {
	return z.optional(z.string()).check(
		z.superRefine(async (value, ctx) => {
			if (value === undefined || value === '') {
				return;
			}

			const lib = await loadLibphonenumber();
			if (!lib.isValidPhoneNumber(value)) {
				ctx.addIssue({
					code: 'custom',
					message: rule.message,
				});
			}
		}),
	);
}

/**
 * The `phone` rule that checks a complete number with `libphonenumber-js`, the default rule of every `phone-input`.
 *
 * @remarks
 * It replaces the core `phone` rule, which checks E.164 syntax only, for every element of an engine that registers
 * it. It lives apart from the widget so a client without the widget, or a headless server, registers it alone with
 * `createFormEngine({ elements, validations: [createPhoneValidationRegistration()] })`.
 */
export function createPhoneValidationRegistration(): ValidationRegistration<PhoneRule> {
	return {
		$type: 'phone',
		schema: PhoneRuleSchema,
		metadata: { name: 'Phone', description: 'The text is a complete phone number.' },
		category: 'string',
		handler: createPhoneValidationSchema,
		defaultFor: ['phone-input'],
	};
}
