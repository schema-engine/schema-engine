import { MaskedInput } from '@/components/ui/schema-engine/components/masked-input';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField, fieldText } from '@schema-engine/forms-react/hooks';
import type { MaskedInputFieldProps } from './form-masked-input.types';

export function FormMaskedInput({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: MaskedInputFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onChange: propsOnChange,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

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
			<MaskedInput
				{...fieldProps}
				mask={config.mask}
				unmask={config.unmask}
				definitions={config.definitions}
				placeholder={config.placeholder}
				autoComplete={config.autoComplete}
				autoFocus={config.autoFocus}
				inputMode={config.inputMode}
				value={fieldText(value)}
				onAccept={onChange}
			/>
		</FieldGroup>
	);
}
