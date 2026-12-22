import type { TextareaFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	TextareaFieldExtensionSchema,
	TextareaFieldSchema,
	textareaFieldExample,
	textareaFieldValue,
} from '@schema-engine/forms/default-elements';
export type { TextareaFieldConfig } from '@schema-engine/forms/default-elements';

export type TextareaFieldProps = TextareaFieldConfig & RendererDisabled;
