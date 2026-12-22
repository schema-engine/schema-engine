import type { ComboboxFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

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

export type ComboboxFieldProps = ComboboxFieldConfig & RendererDisabled;
