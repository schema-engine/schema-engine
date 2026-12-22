import type { DropZoneFieldConfig } from '@schema-engine/forms/default-elements';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export {
	DropZoneFieldExtensionSchema,
	DropZoneFieldSchema,
	dropZoneFieldExample,
	dropZoneFieldValue,
} from '@schema-engine/forms/default-elements';
export type { DropZoneFieldConfig } from '@schema-engine/forms/default-elements';

export type DropZoneFieldProps = DropZoneFieldConfig & RendererDisabled;
