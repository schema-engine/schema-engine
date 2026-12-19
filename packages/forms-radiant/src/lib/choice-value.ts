import type { BoundProps } from '@schema-engine/forms';
export function serializeChoiceValue(value: unknown): string | undefined {
	if (value == null || value === '') {
		return undefined;
	}

	if (Array.isArray(value)) {
		return (
			value
				.map((item) =>
					typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean'
						? String(item)
						: '',
				)
				.filter(Boolean)
				.join(',') || undefined
		);
	}

	if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
		return String(value);
	}

	return undefined;
}

/** An option of a choice element: the value it declares is the one the form holds when it is chosen. */
export interface ChoiceOption {
	readonly value: string | number;
	readonly label: string;
	readonly disabled?: boolean;
	/** Text about the option, read after its label: the control describes the option with it and leaves it out of the name. */
	readonly description?: string;
}

/**
 * The text of each value a choice control holds: Radiant UI keys its options by the text of their values.
 *
 * @remarks
 * Only a string, a number or a boolean has text a key can stand for. An empty value, an object and any other
 * value holds no key, so `String` never turns one into `[object Object]`.
 */
export function choiceKeys(value: unknown): string[] {
	const keys: string[] = [];
	for (const item of Array.isArray(value) ? value : [value]) {
		if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
			if (item !== '') keys.push(String(item));
		}
	}
	return keys;
}

/**
 * The value the option a key stands for declares, so a number stays a number.
 *
 * @remarks A key no option has stays text.
 */
export function choiceValueOf(options: readonly ChoiceOption[], key: string): string | number {
	return options.find((option) => String(option.value) === key)?.value ?? key;
}

/** The options a Radiant UI listbox, radio group or checkbox group renders, keyed by the text of their values. */
export function choiceControlOptions(options: readonly ChoiceOption[]) {
	return options.map((option) => ({
		value: String(option.value),
		label: option.label,
		disabled: option.disabled,
		description: option.description,
	}));
}

/**
 * Whether the options of a choice element are not, for now, the list the form checks a pick against: they are bound to a
 * derivation whose result is not `ready`.
 */
export function hasUnsettledOptions(config: object): boolean {
	const status = (config as Partial<BoundProps<'options'>>).derived?.options?.status;
	return status !== undefined && status !== 'ready';
}
