import type { InputFieldOutput } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	InputFieldExtensionSchema,
	InputFieldSchema,
	inputFieldExample,
	inputFieldValue,
} from '@schema-engine/forms/default-elements';
export type { InputFieldConfig, InputFieldOutput } from '@schema-engine/forms/default-elements';

export type InputFieldProps = InputFieldOutput & RendererDisabled;
