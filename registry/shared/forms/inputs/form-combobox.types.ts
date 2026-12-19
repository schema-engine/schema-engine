import type { BoundProps } from '@schema-engine/forms';
import type { ComboboxOption, ComboboxFieldConfig } from '@schema-engine/forms/default-elements';

export {
	ComboboxOptionSchema,
	ComboboxFieldExtensionSchema,
	ComboboxFieldConfigSchema,
	comboboxFieldValue,
} from '@schema-engine/forms/default-elements';
export type {
	ComboboxOption,
	ComboboxFieldExtension,
	ComboboxFieldConfig,
} from '@schema-engine/forms/default-elements';

export type ComboboxFieldProps = ComboboxFieldConfig &
	Partial<BoundProps<'options'>> & {
		onChange?: (value: ComboboxOption['value'] | ComboboxOption['value'][]) => void;
		onBlur?: () => void;
		onFocus?: () => void;
	};
