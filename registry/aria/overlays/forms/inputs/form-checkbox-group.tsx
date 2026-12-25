import {
	FieldGroupRoot,
	FieldLabel,
	FieldInputContainer,
	FieldContent,
	FieldDescription,
	FieldHint,
} from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import { hasSettledOptions, isSameChoice, pickChoiceValues } from '@schema-engine/forms';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { CheckboxGroupFieldProps } from '@/components/schema-engine/forms/inputs/form-checkbox-group.types';

export function FormCheckboxGroup({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: CheckboxGroupFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onChange: propsOnChange,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	const selectedValues = Array.isArray(value) ? value : [];
	const isHorizontal = config.orientation === 'horizontal';
	const labelId = config.label ? `${fieldProps.id}-label` : undefined;

	/** A value shows the option spelled like it as chosen, as a native control does, whatever type each is. */
	const isChosen = (itemValue: string | number) => selectedValues.some((item) => isSameChoice(item, itemValue));

	const handleChange = (itemValue: string | number, checked: boolean) => {
		const others = selectedValues.filter((item) => !isSameChoice(item, itemValue));
		const keys = checked ? [...others, itemValue] : others;
		onChange(pickChoiceValues(config.options, selectedValues, keys, hasSettledOptions(config)));
	};

	return (
		<FieldGroupRoot style={containerStyles} {...focusProps}>
			{config.label ? (
				<FieldLabel id={labelId} required={required} error={error} className="mb-4">
					{config.label}
				</FieldLabel>
			) : null}
			<FieldContent>
				<div
					aria-describedby={fieldProps['aria-describedby']}
					aria-labelledby={labelId}
					className={isHorizontal ? 'flex flex-wrap gap-4' : 'space-y-3'}
					role="group"
				>
					{config.options.map((option, index) => {
						const descriptionId = option.description
							? `${fieldProps.id}-option-${index}-description`
							: undefined;
						return (
							<FieldInputContainer
								key={option.value}
								className={descriptionId ? 'items-start' : undefined}
							>
								<Checkbox
									id={`${fieldProps.id}-${option.value}`}
									isSelected={isChosen(option.value)}
									onChange={(checked: boolean) => handleChange(option.value, Boolean(checked))}
									isDisabled={fieldProps.disabled || option.disabled}
									isReadOnly={fieldProps.readOnly}
									isInvalid={fieldProps['aria-invalid']}
									autoFocus={config.autoFocus}
									aria-describedby={descriptionId}
								/>
								<div className="grid gap-0.5">
									<Label htmlFor={`${fieldProps.id}-${option.value}`}>{option.label}</Label>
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
