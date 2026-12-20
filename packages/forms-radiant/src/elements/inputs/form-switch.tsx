import { RuiSwitch } from '@ecopages/radiant-ui/switch';
import { FieldGroup } from '../field-group.js';
import type { SwitchFieldProps } from './form-switch.types.js';

export function FormSwitch(config: SwitchFieldProps) {
	return (
		<FieldGroup config={config} labelPlacement="after">
			<RuiSwitch
				id={config.id}
				name={config.name}
				checked={config.defaultValue === true}
				disabled={config.disabled}
			/>
		</FieldGroup>
	);
}
