import type { FormMessages } from '../components/provider.js';

/** One option of a tag's Radiant UI control, keyed by the text of the value the option declares. */
export interface ControlOption {
	value: string;
	label: string;
	disabled?: boolean;
	/** Text about the option, read after its label: the control describes the option with it and leaves it out of the name. */
	description?: string;
}

interface NamedControlProps {
	/** The name the field registers the control under. */
	name: string;
	/** Whether the element, a container around it or a constraint disables the field. */
	disabled: boolean;
}

interface ListControlProps extends NamedControlProps {
	/** The text of each chosen value, a list even for a single choice. */
	value: string[];
	options: ControlOption[];
	selectionMode: 'single' | 'multiple';
	placeholder: string;
	/** The renderer's `messages`, for the parts of the control that it names; `undefined` while it has none. */
	messages?: FormMessages;
}

/** What the render of a `defineControlField` tag receives, by its `control`: each value as the Radiant UI control holds it. */
export interface ControlFieldProps {
	select: ListControlProps;
	combobox: ListControlProps & {
		/** For the text input, which only this keeps from being typed in before the scripts load. */
		readOnly: boolean;
		/** The label of a single choice, for the input a server renders before the control writes it. */
		selectedLabel?: string;
	};
	radio: NamedControlProps & {
		/** The text of the chosen value, `''` when nothing is chosen. */
		value: string;
		/** Every option is `disabled` while the field is: `rui-radio-group` takes it from its options. */
		options: ControlOption[];
	};
	'checkbox-group': NamedControlProps & {
		value: string[];
		options: ControlOption[];
		orientation: 'horizontal' | 'vertical';
	};
	slider: NamedControlProps & {
		/** The one thumb's number; while the form holds none, the number the thumb shows. */
		value: number[];
		min: number;
		max: number;
		step: number;
		orientation: 'horizontal' | 'vertical';
		readOnly: boolean;
	};
}
