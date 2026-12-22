import type { NumberFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	NumberFieldExtensionSchema,
	NumberFieldConfigSchema,
	numberFieldValue,
} from '@schema-engine/forms/default-elements';
export type { NumberFieldExtension, NumberFieldConfig } from '@schema-engine/forms/default-elements';

export type NumberFieldProps = NumberFieldConfig & RendererDisabled;
