import {
	FieldGroupRoot,
	FieldLabel,
	FieldInputContainer,
	FieldContent,
	FieldDescription,
	FieldHint,
} from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers } from '@schema-engine/forms-react/hooks';
import { mergeControlProps } from '@schema-engine/forms';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { CheckboxGroupFieldProps } from './form-checkbox-group.types';

export function FormCheckboxGroup({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: CheckboxGroupFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	const selectedValues = Array.isArray(value) ? value : [];
	const isHorizontal = config.orientation === 'horizontal';
	const labelId = config.label ? `${config.id}-label` : undefined;
	/** Spread, not named: Base UI's checkbox takes `readOnly`, Radix's has none and relies on the field ignoring the write. */
	const readOnlyProps = { readOnly: fieldProps.readOnly, 'aria-readonly': fieldProps['aria-readonly'] };

	/** Writes only what the list holds: a value a new list dropped has no checkbox to clear it with. */
	/** Writes only what the list holds: a value a new list dropped has no checkbox to clear it with. */
	const handleChange = (itemValue: string | number, checked: boolean) => {
		const held = selectedValues.filter((v) => config.options.some((option) => option.value === v));
		const newValues = checked ? [...held, itemValue] : held.filter((v) => v !== itemValue);
		combineHandlers(onChange, propsOnChange)(newValues);
	};

	return (
		<FieldGroupRoot style={containerStyles} {...focusProps}>
			{config.label && (
				<FieldLabel id={labelId} required={required} error={error} className="mb-4">
					{config.label}
				</FieldLabel>
			)}
			<FieldContent>
				<div
					{...mergeControlProps({ id: config.id }, config.htmlAttributes)}
					aria-describedby={fieldProps['aria-describedby']}
					aria-labelledby={labelId}
					className={isHorizontal ? 'flex flex-wrap gap-4' : 'space-y-3'}
					role="group"
				>
					{config.options.map((option, index) => {
						const descriptionId = option.description
							? `${config.id}-option-${index}-description`
							: undefined;
						return (
							<FieldInputContainer
								key={option.value}
								className={descriptionId ? 'items-start' : undefined}
							>
								<Checkbox
									id={`${config.id}-${option.value}`}
									checked={selectedValues.includes(option.value)}
									onCheckedChange={(checked) => handleChange(option.value, Boolean(checked))}
									disabled={fieldProps.disabled || option.disabled}
									{...readOnlyProps}
									aria-invalid={fieldProps['aria-invalid']}
									autoFocus={config.autoFocus}
									aria-describedby={descriptionId}
								/>
								<div className="grid gap-0.5">
									<Label htmlFor={`${config.id}-${option.value}`}>{option.label}</Label>
									{descriptionId ? (
										<FieldDescription id={descriptionId}>{option.description}</FieldDescription>
									) : null}
								</div>
							</FieldInputContainer>
						);
					})}
				</div>
				<FieldHint
					error={error}
					errorProps={errorProps}
					description={config.description}
					descriptionProps={descriptionProps}
					display="alternate"
				/>
			</FieldContent>
		</FieldGroupRoot>
	);
}
