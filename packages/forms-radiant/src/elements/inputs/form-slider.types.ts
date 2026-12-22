import type { SliderFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	SliderFieldExtensionSchema,
	SliderFieldConfigSchema,
	sliderFieldValue,
} from '@schema-engine/forms/default-elements';
export type { SliderFieldExtension, SliderFieldConfig } from '@schema-engine/forms/default-elements';

export type SliderFieldProps = SliderFieldConfig & RendererDisabled;
