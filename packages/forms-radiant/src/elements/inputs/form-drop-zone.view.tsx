import { FieldGroup } from '../field-group.js';
import type { DropZoneFieldProps } from './form-drop-zone.types.js';

/** The tag of the host the field prints and the module of `form-drop-zone` defines. */
export const DROP_ZONE_TAG = 'se-drop-zone';

const Host = DROP_ZONE_TAG;

export function FormDropZone(config: DropZoneFieldProps) {
	return (
		<FieldGroup config={config} defaultValue={config.defaultValue ?? []}>
			<Host
				name={config.name}
				maxFiles={config.maxFiles ?? 1}
				maxSize={config.maxSize ?? 0}
				minSize={config.minSize ?? 0}
				accept={config.accept}
				disabled={config.disabled}
			/>
		</FieldGroup>
	);
}
