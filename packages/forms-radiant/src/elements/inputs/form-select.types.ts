import type { BoundProps } from '@schema-engine/forms';
import type { SelectFieldConfig } from '@schema-engine/forms/default-elements';

export {
	SelectOptionSchema,
	SelectFieldExtensionSchema,
	SelectFieldConfigSchema,
	selectFieldValue,
} from '@schema-engine/forms/default-elements';
export type { SelectOption, SelectFieldExtension, SelectFieldConfig } from '@schema-engine/forms/default-elements';

export type SelectFieldProps = SelectFieldConfig & Partial<BoundProps<'options'>>;
