import { Checkbox } from '@/components/ui/checkbox';
import {
	FieldGroupRoot,
	FieldLabel,
	FieldInputContainer,
	FieldContent,
	FieldHint,
} from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers } from '@schema-engine/forms-react/hooks';
import type { CheckboxFieldProps } from './form-checkbox.types';

export function FormCheckbox({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: CheckboxFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, containerStyles } =
		useFormField(config, {
			controlled: true,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	return (
		<FieldGroupRoot style={containerStyles} {...focusProps}>
			<FieldContent>
				<FieldInputContainer>
					<Checkbox
						{...fieldProps}
						id={config.id}
						checked={Boolean(value)}
						onCheckedChange={(checked) => {
							if (!fieldProps.readOnly) combineHandlers(onChange, propsOnChange)(checked === true);
						}}
						autoFocus={config.autoFocus}
						data-state={config.indeterminate ? 'indeterminate' : undefined}
						aria-label={config.label}
					/>
					{config.label && (
						<FieldLabel htmlFor={config.id} error={error}>
							{config.label}
						</FieldLabel>
					)}
				</FieldInputContainer>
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
