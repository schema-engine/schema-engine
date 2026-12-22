import type { RadioFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	RadioOptionSchema,
	RadioFieldExtensionSchema,
	RadioFieldConfigSchema,
	radioFieldValue,
} from '@schema-engine/forms/default-elements';
export type { RadioOption, RadioFieldExtension, RadioFieldConfig } from '@schema-engine/forms/default-elements';

export type RadioFieldProps = RadioFieldConfig & RendererDisabled;
