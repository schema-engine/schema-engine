import type { CheckboxFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	CheckboxFieldExtensionSchema,
	CheckboxFieldConfigSchema,
	checkboxFieldValue,
} from '@schema-engine/forms/default-elements';
export type { CheckboxFieldExtension, CheckboxFieldConfig } from '@schema-engine/forms/default-elements';

export type CheckboxFieldProps = CheckboxFieldConfig & RendererDisabled;
