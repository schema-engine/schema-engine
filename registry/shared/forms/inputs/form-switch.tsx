import { Switch } from '@/components/ui/switch';
import {
	FieldGroupRoot,
	FieldLabel,
	FieldInputContainer,
	FieldContent,
	FieldHint,
} from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers } from '@schema-engine/forms-react/hooks';
import type { SwitchFieldProps } from './form-switch.types';

export function FormSwitch({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: SwitchFieldProps) {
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
					<Switch
						{...fieldProps}
						id={config.id}
						checked={Boolean(value)}
						onCheckedChange={(checked: boolean) => {
							if (!fieldProps.readOnly) combineHandlers(onChange, propsOnChange)(checked);
						}}
						autoFocus={config.autoFocus}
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
