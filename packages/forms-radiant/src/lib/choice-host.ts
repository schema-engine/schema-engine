import { prop } from '@ecopages/radiant';
import { choiceValueOf, findChoiceOption, pickChoiceValues } from '@schema-engine/forms';
import { choiceKeys, type ChoiceOption } from './choice-value.js';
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
 * keys and back to the value its option declares, so a value of another type, `1` beside an option of `'1'`, shows
 * that option as chosen, as a native control does. A single choice that is cleared is `''`, the empty value the
 * form holds for a field nothing was chosen in. The options may change under a value, as those bound to a
 * derivation do: the form keeps the value, and the control writes over it only when the user chooses.
 */
export abstract class ChoiceHost<THeld extends string | string[]> extends ControlHost<ChoiceValue, THeld> {
	@prop({ type: Array }) options: readonly ChoiceOption[] = [];
	@prop({ type: Object, transform: choiceValueTransform }) value: ChoiceValue = '';
	/** Whether the options may not be the list the form checks a pick against, so a pick leaves the other choices alone. */
	@prop({ type: Boolean, defaultValue: false }) unsettled = false;

	/**
	 * The value of each option the control holds the key of: a list when `many`, else the first, or `''` when nothing is chosen.
	 *
	 * @remarks
	 * A list is what {@link pickChoiceValues} writes of the control's picks. A value no enabled option is spelled like
	 * cannot be unchosen in the control, so the form's such values are picks beside the keys it can choose.
	 */
	protected chosen(held: unknown, many: boolean): ChoiceValue {
		const keys = choiceKeys(held);
		if (!many) return keys.length > 0 ? choiceValueOf(this.options, keys[0]!) : '';
		const enabled = (item: string | number) => {
			const option = findChoiceOption(this.options, item);
			return option !== undefined && !option.disabled;
		};
		const values = Array.isArray(this.value) ? this.value : [];
		const picks = [...values.filter((item) => !enabled(item)), ...keys.filter(enabled)];
		return pickChoiceValues(this.options, values, picks, !this.unsettled);
	}
}
