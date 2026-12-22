import type { CheckboxGroupFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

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

export type CheckboxGroupFieldProps = CheckboxGroupFieldConfig & RendererDisabled;
