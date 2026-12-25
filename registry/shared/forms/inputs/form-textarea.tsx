import { Textarea } from '@/components/ui/textarea';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField, fieldText } from '@schema-engine/forms-react/hooks';
import type { TextareaFieldProps } from './form-textarea.types';

export function FormTextarea({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: TextareaFieldProps) {
	const { focusProps, defaultValue, error, errorProps, descriptionProps, fieldProps, required, containerStyles } =
		useFormField(config, {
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
			<Textarea
				{...fieldProps}
				defaultValue={fieldText(defaultValue)}
				onChange={(event) => {
					fieldProps.onChange(event);
					propsOnChange?.(event.target.value);
				}}
				placeholder={config.placeholder}
				rows={config.rows}
				cols={config.cols}
				spellCheck={config.spellCheck}
				wrap={config.wrap}
				style={{ resize: config.resize }}
			/>
		</FieldGroup>
	);
}
