import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
	FieldGroupRoot,
	FieldLabel,
	FieldInputContainer,
	FieldContent,
	FieldDescription,
	FieldHint,
} from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers } from '@schema-engine/forms-react/hooks';
import type { RadioFieldProps } from './form-radio.types';
import { Label } from '@/components/ui/label';

export function FormRadio({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: RadioFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	const labelId = config.label ? `${config.id}-label` : undefined;

	return (
		<FieldGroupRoot style={containerStyles} {...focusProps}>
			{config.label && (
				<FieldLabel id={labelId} required={required} error={error} className="mb-4">
					{config.label}
				</FieldLabel>
			)}
			<FieldContent className="space-y-3">
				<RadioGroup
					{...fieldProps}
					aria-labelledby={labelId}
					value={config.options.some((option) => String(option.value) === String(value)) ? String(value) : ''}
					onValueChange={(val: unknown) => {
						if (fieldProps.readOnly) return;
						combineHandlers(
							onChange,
							propsOnChange,
						)(config.options.find((option) => String(option.value) === String(val))?.value ?? String(val));
					}}
					className={config.orientation === 'horizontal' ? 'flex space-x-4' : 'space-y-2'}
					autoFocus={config.autoFocus}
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
								<RadioGroupItem
									value={String(option.value)}
									disabled={fieldProps.disabled || option.disabled}
									id={`${config.id}-${option.value}`}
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
				</RadioGroup>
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
