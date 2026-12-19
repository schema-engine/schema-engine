import { hasSettledOptions } from '@schema-engine/forms';
import { FieldGroup } from '../field-group.js';
import type { SelectFieldProps } from './form-select.types.js';

/** The tag of the host the field prints and the module of `form-select` defines. */
export const SELECT_TAG = 'se-select';

/**
 * The field of a `select`, around a host of `tag`.
 *
 * @remarks Every host of a select takes the props of the built-in one.
 */
export function selectField(tag: string, config: SelectFieldProps) {
	const Host = tag as typeof SELECT_TAG;
	return (
		<FieldGroup config={config} labelFor={false}>
			<Host
				name={config.name}
				disabled={config.disabled}
				options={config.options}
				unsettled={!hasSettledOptions(config)}
				multiple={Boolean(config.multiple)}
				placeholder={config.placeholder}
				value={config.defaultValue}
			/>
		</FieldGroup>
	);
}
