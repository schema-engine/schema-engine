import type { InputOTPFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	InputOTPFieldExtensionSchema,
	InputOTPFieldConfigSchema,
	inputOTPFieldValue,
} from '@schema-engine/forms/default-elements';
export type { InputOTPFieldExtension, InputOTPFieldConfig } from '@schema-engine/forms/default-elements';

export type InputOTPFieldProps = InputOTPFieldConfig & RendererDisabled;
