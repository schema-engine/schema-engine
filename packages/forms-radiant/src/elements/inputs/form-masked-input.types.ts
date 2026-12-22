import type { MaskedInputFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	MaskedInputFieldExtensionSchema,
	MaskedInputFieldSchema,
	maskedInputFieldExample,
	maskedInputFieldValue,
} from '@schema-engine/forms/default-elements';
export type { MaskedInputFieldConfig } from '@schema-engine/forms/default-elements';

export type MaskedInputFieldProps = MaskedInputFieldConfig & RendererDisabled;
