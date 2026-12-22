import type { ElementRenderProps } from '@schema-engine/forms';
import type { ArrayElementConfigSchema } from '@schema-engine/forms/default-elements';
import type { ElementPlace } from '../../contexts/form-engine-owner.js';
import type { RendererDisabled } from '../renderer-disabled.types.js';

export { ArrayElementConfigSchema } from '@schema-engine/forms/default-elements';
export type { ArrayElementsConfig, ArrayElementsInput } from '@schema-engine/forms/default-elements';

export type ArrayElementsProps = ElementRenderProps<
	typeof ArrayElementConfigSchema,
	{
		/** The ids the server's container gave the rows it rendered, from the hydration the form instance serializes. */
		ssrRowIds?: readonly string[];
		initialFormValues?: Record<string, unknown>;
		/** Where the form's config holds the array, for its rows to say where their elements are. */
		place?: ElementPlace;
	} & RendererDisabled
>;
