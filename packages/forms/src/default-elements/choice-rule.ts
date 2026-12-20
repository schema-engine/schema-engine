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
 * The list a pick among several choices writes.
 *
 * @param options - The options of the field
 * @param held - The values the form holds
 * @param controlKeys - The keys, or values, the control reports as chosen after the pick
 * @param settled - Whether `options` are the list the form checks a pick against ({@link hasSettledOptions})
 *
 * @remarks
 * A reported choice is written as the value its option declares. A held value that no enabled option holds, because the
 * list lacks or disables it, cannot be unchosen, whatever the control reports of it. A settled list leaves it out, as it
 * would be refused for as long as the form is open. While the list is not settled, the one that follows may offer it, so
 * it stays, as the form holds it.
 *
 * The chosen values come in the order the control reports them. A held value that stays because it cannot be unchosen
 * goes back to the place it had in `held`, so picking something else does not move it.
 */
export function pickChoiceValues(
	options: readonly Pick<ChoiceOption, 'value' | 'disabled'>[],
	held: readonly ChoiceOption['value'][],
	controlKeys: readonly ChoiceOption['value'][],
	settled: boolean,
): ChoiceOption['value'][] {
	const enabledOption = (choice: ChoiceOption['value']) => {
		const option = findChoiceOption(options, choice);
		return option?.disabled ? undefined : option;
	};
	const picked = controlKeys.flatMap((key) => enabledOption(key)?.value ?? []);
	if (!settled) {
		held.forEach((value, place) => {
			if (!enabledOption(value)) picked.splice(place, 0, value);
		});
	}
	return picked;
}

/**
 * Whether the options of a choice element are the list the form checks a pick against: written in the config, or bound
 * to a derivation whose result is `ready`.
 *
 * @param config - The config of a choice element, which holds `derived` where its options are bound
 */
export function hasSettledOptions(config: Partial<BoundProps<'options'>> & { readonly options?: unknown }): boolean {
	const status = config.derived?.options?.status;
	return status === undefined || status === 'ready';
}
