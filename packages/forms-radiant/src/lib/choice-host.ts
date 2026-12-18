import { prop } from '@ecopages/radiant';
import { choiceKeys, choiceValueOf, type ChoiceOption } from './choice-value.js';
import { ControlHost } from './control-host.js';

/** The value a choice element declares: an option's own value, or a list of them with `multiple`. */
export type ChoiceValue = string | number | Array<string | number>;

/** The attribute channel of `value`, which is a string, a number or a list of them: JSON, and the text itself when it is not JSON. */
const choiceValueTransform = {
	fromAttribute: (text: string | null): ChoiceValue => {
		if (text === null) return '';
		try {
			return JSON.parse(text);
		} catch {
			return text;
		}
	},
	toAttribute: (value: ChoiceValue) => JSON.stringify(value),
};

/**
 * A {@link ControlHost} around a Radiant UI control that chooses among options.
 *
 * @remarks
 * The control keys its options by the text of their values, so each element maps the declared value to those
 * keys and back to the value its option declares. A single choice that is cleared is `''`, the empty value the
 * form holds for a field nothing was chosen in. The options may change under a value, as those bound to a
 * derivation do: the form keeps the value, and the control writes over it only when the user chooses.
 */
export abstract class ChoiceHost<THeld extends string | string[]> extends ControlHost<ChoiceValue, THeld> {
	@prop({ type: Array }) options: readonly ChoiceOption[] = [];
	@prop({ type: Object, transform: choiceValueTransform }) value: ChoiceValue = '';

	/**
	 * The keys of the values the control shows as chosen.
	 *
	 * @remarks
	 * A value an option spells alike but declares with another type, `1` beside an option of `'1'`, has no key: the
	 * form refuses it, so the control shows nothing chosen for it.
	 */
	protected keysOf(value: unknown): string[] {
		return choiceKeys(
			(Array.isArray(value) ? value : [value]).filter(
				(item) =>
					this.options.some((option) => option.value === item) ||
					this.options.every((option) => String(option.value) !== String(item)),
			),
		);
	}

	/**
	 * The value of each option the control holds the key of: a list when `many`, else the first, or `''` when nothing is chosen.
	 *
	 * @remarks
	 * A list leaves out a key no option has, which a control still holds after its options changed: the user cannot
	 * unchoose it, so it would be refused for as long as the form is open.
	 */
	protected chosen(held: unknown, many: boolean): ChoiceValue {
		const values = choiceKeys(held)
			.filter((key) => !many || this.options.some((option) => String(option.value) === key))
			.map((key) => choiceValueOf(this.options, key));
		return many ? values : (values[0] ?? '');
	}
}
