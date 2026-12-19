import { PhoneInput } from '@/components/ui/schema-engine/components/phone-input';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers, fieldText } from '@schema-engine/forms-react/hooks';
import type { PhoneInputFieldProps } from './form-phone-input.types';
import type { Country } from 'react-phone-number-input';

export function FormPhoneInput({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: PhoneInputFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	const { defaultCountry, international, placeholder } = config;

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={config.id}
			hiddenLabel={!config.label}
			required={required}
			description={config.description}
			descriptionProps={descriptionProps}
			error={error}
			errorProps={errorProps}
			style={containerStyles}
		>
			<PhoneInput
				{...fieldProps}
				fieldLabel={config.label || config.name}
				value={fieldText(value)}
				defaultCountry={defaultCountry as Country | undefined}
				international={international}
				onChange={combineHandlers(onChange, propsOnChange)}
				placeholder={placeholder}
			/>
		</FieldGroup>
	);
}
