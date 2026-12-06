import { RuiInput } from '@ecopages/radiant-ui/input';
import { FieldGroup } from '../field-group.js';
import type { InputFieldProps } from './form-input.types.js';

export function FormInput(config: InputFieldProps) {
	const { inputType, placeholder } = config;

	return (
		<FieldGroup config={config}>
			<RuiInput
				id={config.id}
				name={config.name}
				type={inputType}
				value={typeof config.defaultValue === 'string' ? config.defaultValue : undefined}
				placeholder={placeholder}
				autocomplete={config.autoComplete}
				autofocus={config.autoFocus}
				inputMode={config.inputMode}
				spellcheck={config.spellCheck}
				disabled={config.disabled}
				readonly={config.readOnly}
			/>
		</FieldGroup>
	);
}
