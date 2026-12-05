import { DatePicker } from '@/components/ui/schema-engine/components/date-picker';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers } from '@schema-engine/forms-react/hooks';
import type { DateFieldProps } from './form-date.types';

export function FormDate({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: DateFieldProps) {
	const { focusProps, value, error, onChange, fieldProps, required, containerStyles } = useFormField(config, {
		controlled: true,
		onFocus: propsOnFocus,
		onBlur: propsOnBlur,
	});

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={config.id}
			hiddenLabel={!config.label}
			required={required}
			description={config.description}
			error={error}
			style={containerStyles}
		>
			<DatePicker
				{...fieldProps}
				id={config.id}
				value={typeof value === 'string' ? value : ''}
				placeholder={config.placeholder}
				dateFormat={config.dateFormat}
				min={config.min}
				max={config.max}
				onChange={combineHandlers(onChange, propsOnChange)}
				autoFocus={config.autoFocus}
				aria-invalid={error ? true : undefined}
			/>
		</FieldGroup>
	);
}
