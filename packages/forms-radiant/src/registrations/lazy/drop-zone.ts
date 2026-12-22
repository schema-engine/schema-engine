import {
	DropZoneElementContract,
	type ElementBinding,
	type DropZoneFieldConfig,
} from '@schema-engine/forms/default-elements';
import { FormDropZone, DROP_ZONE_TAG } from '../../elements/inputs/form-drop-zone.view.js';
import { lazyRender } from '../../lib/lazy-element.js';
import { loadWidgets } from './load-widgets.js';

/** The lazy registration of the DropZone: the widget loads with the others, as one chunk, on first use. */
export const lazyDropZone = () =>
	({
		...DropZoneElementContract,
		render: lazyRender<DropZoneFieldConfig & { ownDisabled?: boolean }>(DROP_ZONE_TAG, loadWidgets, FormDropZone),
	}) satisfies ElementBinding<typeof DropZoneElementContract>;
