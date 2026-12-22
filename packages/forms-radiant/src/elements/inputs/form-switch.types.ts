import type { SwitchFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	SwitchFieldExtensionSchema,
	SwitchFieldConfigSchema,
	switchFieldValue,
} from '@schema-engine/forms/default-elements';
export type { SwitchFieldExtension, SwitchFieldConfig } from '@schema-engine/forms/default-elements';

export type SwitchFieldProps = SwitchFieldConfig & RendererDisabled;
