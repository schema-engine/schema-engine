import { prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { findChoiceOption, pickChoiceValues } from '@schema-engine/forms';
import { formEngineContext, type FormMessages } from '../components/provider.js';
import { choiceControlOptions, choiceKeys, type ChoiceOption } from './choice-value.js';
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

	/** The renderer's `messages`, for the parts of the control that it names. */
	@contextSelector({ context: formEngineContext, select: (context) => context?.messages })
	@state
	protected messages?: FormMessages = undefined;

	/**
	 * The chips of the chosen options, as a multiple select or combobox passes them to `RuiEmbeddedTagGroup`.
	 *
	 * @remarks
	 * A server render prints them, so the choices show before the scripts load, and the control hides them once it
	 * paints its own. They are also what keeps the painted chips, and the focus on them, through a re-render: without
	 * them Radiant UI 0.8.11's wrapper renders an empty child slot, whose update removes what the control appended.
	 *
	 * They follow the value's order, as the painted chips do, so nothing swaps places on hydration. Their remove
	 * buttons are disabled while the host is, since a printed button is in the tab order until the control hides it.
	 */
	protected chosenChips() {
		const options = choiceControlOptions(this.options);
		return choiceKeys(this.value).flatMap((key) => {
			const option = options.find((candidate) => candidate.value === key);
			return option ? [{ ...option, disabled: this.disabled || option.disabled }] : [];
		});
	}

	/**
	 * The value of each option the control holds the key of: a list when `many`, else the first, or `''` when nothing is chosen.
	 *
	 * @remarks A list is what {@link pickChoiceValues} writes of the keys the control holds.
	 */
	protected chosen(held: unknown, many: boolean): ChoiceValue {
		const keys = choiceKeys(held);
		if (!many) return keys.length > 0 ? (findChoiceOption(this.options, keys[0])?.value ?? keys[0]!) : '';
		return pickChoiceValues(this.options, Array.isArray(this.value) ? this.value : [], keys, !this.unsettled);
	}
}
