/**
 * How a choice control and the value of its field meet, for every renderer: a control keys an option by the text of
 * its value, and the form holds the value the option declares.
 */
import type { BoundProps } from '../types/bound-props.js';
import type { ChoiceOption } from './option-value.js';

/**
 * Whether two values name the same choice: they are spelled alike, as `1` and `'1'` are.
 *
 * @remarks A native control keeps text, so a value shows the option of that text as chosen, whatever type each is.
 */
export function isSameChoice(left: unknown, right: unknown): boolean {
	return String(left) === String(right);
}

/** The option a value shows as chosen, disabled or not, or `undefined` when no option is spelled like it. */
export function findChoiceOption<TOption extends { readonly value: unknown }>(
	options: readonly TOption[],
	value: unknown,
): TOption | undefined {
	return options.find((option) => isSameChoice(option.value, value));
}

/**
 * The value the option of a key declares, so a number stays a number.
 *
 * @remarks A key no option has is returned as it is.
 */
export function choiceValueOf<TOption extends { readonly value: unknown }>(
	options: readonly TOption[],
	key: string,
): TOption['value'] | string {
	return findChoiceOption(options, key)?.value ?? key;
}

/**
 * The list a pick among several choices writes.
 *
 * @param options - The options of the field
 * @param held - The values the form holds
 * @param picks - Every choice the control holds after the pick, as values or as their keys
 * @param settled - Whether `options` are the list the form checks a pick against ({@link hasSettledOptions})
 *
 * @remarks
 * A pick is written as the value its option declares. A choice the list lacks, or whose option it disables, cannot be
 * unchosen, so a settled list leaves it out: it would be refused for as long as the form is open. While the list is not
 * settled, the one that follows may offer it, so it stays, as the form holds it.
 */
export function pickChoiceValues(
	options: readonly Pick<ChoiceOption, 'value' | 'disabled'>[],
	held: readonly ChoiceOption['value'][],
	picks: readonly ChoiceOption['value'][],
	settled: boolean,
): ChoiceOption['value'][] {
	return picks.flatMap((pick) => {
		const option = findChoiceOption(options, pick);
		if (option && !option.disabled) return [option.value];
		return settled ? [] : [held.find((item) => isSameChoice(item, pick)) ?? pick];
	});
}

/**
 * Whether the options of a choice element are the list the form checks a pick against: written in the config, or bound
 * to a derivation whose result is `ready`.
 *
 * @param config - The config a renderer's element receives, which holds `derived` where its options are bound
 */
export function hasSettledOptions(config: object): boolean {
	const status = (config as Partial<BoundProps<'options'>>).derived?.options?.status;
	return status === undefined || status === 'ready';
}
