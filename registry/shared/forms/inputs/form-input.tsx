import { Input } from '@/components/ui/input';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField, fieldText } from '@schema-engine/forms-react/hooks';
import type { InputFieldProps } from './form-input.types';

export function FormInput({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: InputFieldProps) {
	const { focusProps, defaultValue, error, errorProps, descriptionProps, fieldProps, required, containerStyles } =
		useFormField(config, {
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	const { inputType, autoComplete, autoFocus, inputMode, spellCheck, placeholder } = config;

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={fieldProps.id}
			hiddenLabel={!config.label}
			required={required}
			description={config.description}
			descriptionProps={descriptionProps}
			error={error}
			errorProps={errorProps}
			style={containerStyles}
		>
			<Input
				data-se-control
				{...fieldProps}
				type={inputType}
				defaultValue={fieldText(defaultValue)}
				onChange={(event) => {
					fieldProps.onChange(event);
					propsOnChange?.(event.target.value);
				}}
				placeholder={placeholder}
				autoComplete={autoComplete}
				autoFocus={autoFocus}
				inputMode={inputMode}
				spellCheck={spellCheck}
			/>
		</FieldGroup>
	);
}
