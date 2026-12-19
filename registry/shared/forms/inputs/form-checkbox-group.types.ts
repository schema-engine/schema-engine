import type { BoundProps } from '@schema-engine/forms';
import type { CheckboxGroupFieldConfig } from '@schema-engine/forms/default-elements';

export {
	CheckboxGroupOptionSchema,
	CheckboxGroupFieldExtensionSchema,
	CheckboxGroupFieldConfigSchema,
	checkboxGroupFieldValue,
} from '@schema-engine/forms/default-elements';
export type {
	CheckboxGroupOption,
	CheckboxGroupFieldExtension,
	CheckboxGroupFieldConfig,
} from '@schema-engine/forms/default-elements';

export type CheckboxGroupFieldProps = CheckboxGroupFieldConfig &
	Partial<BoundProps<'options'>> & {
		onChange?: (value: (string | number)[]) => void;
		onBlur?: () => void;
		onFocus?: () => void;
	};
