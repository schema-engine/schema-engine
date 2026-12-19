import {
	FieldGroupRoot,
	FieldLabel,
	FieldInputContainer,
	FieldContent,
	FieldDescription,
	FieldHint,
} from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers } from '@schema-engine/forms-react/hooks';
import type { BoundProps } from '@schema-engine/forms';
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
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	const selectedValues = Array.isArray(value) ? value : [];
	const isHorizontal = config.orientation === 'horizontal';
	const labelId = config.label ? `${config.id}-label` : undefined;

	/**
	 * Whether a pick may hold `item`: once the list is the one the form checks against, only what can be chosen from it,
	 * since a value it lacks or disables cannot be unchosen. Until then the list that follows may offer it.
	 */
	const current = ((config as Partial<BoundProps<'options'>>).derived?.options?.status ?? 'ready') === 'ready';
	const keeps = (item: unknown) =>
		!current || config.options.some((option) => option.value === item && !option.disabled);

	const handleChange = (itemValue: string | number, checked: boolean) => {
		const held = selectedValues.filter(keeps);
		const newValues = checked ? [...held, itemValue] : held.filter((v) => v !== itemValue);
		combineHandlers(onChange, propsOnChange)(newValues);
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
							? `${config.id}-option-${index}-description`
							: undefined;
						return (
							<FieldInputContainer
								key={option.value}
								className={descriptionId ? 'items-start' : undefined}
							>
								<Checkbox
									id={`${config.id}-${option.value}`}
									isSelected={selectedValues.includes(option.value)}
									onChange={(checked: boolean) => handleChange(option.value, Boolean(checked))}
									isDisabled={fieldProps.disabled || option.disabled}
									isReadOnly={fieldProps.readOnly}
									isInvalid={fieldProps['aria-invalid']}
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
