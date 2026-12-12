import { DateRangePicker } from '@/components/ui/schema-engine/components/date-range-picker';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers } from '@schema-engine/forms-react/hooks';
import type { DateRangeFieldProps, DateRangeValue } from './form-date-range.types';

function normalizeDateRange(value: unknown): DateRangeValue {
	if (!value || typeof value !== 'object') {
		return {};
	}

	return {
		from: 'from' in value && typeof value.from === 'string' ? value.from : undefined,
		to: 'to' in value && typeof value.to === 'string' ? value.to : undefined,
	};
}

export function FormDateRange({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: DateRangeFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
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
			descriptionProps={descriptionProps}
			error={error}
			errorProps={errorProps}
			style={containerStyles}
		>
			<DateRangePicker
				{...fieldProps}
				id={config.id}
				value={normalizeDateRange(value)}
				placeholder={config.placeholder}
				dateFormat={config.dateFormat}
				min={config.min}
				max={config.max}
				numberOfMonths={config.numberOfMonths}
				presets={config.presets}
				onChange={combineHandlers(onChange, propsOnChange)}
				autoFocus={config.autoFocus}
				aria-invalid={error ? true : undefined}
			/>
		</FieldGroup>
	);
}
