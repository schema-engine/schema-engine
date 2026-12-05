import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers, fieldText } from '@schema-engine/forms-react/hooks';
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from '@/components/ui/input-otp';
import type { InputOTPFieldProps } from './form-input-otp.types';

export function FormInputOTP({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: InputOTPFieldProps) {
	const { focusProps, value, error, onChange, fieldProps, required, containerStyles } = useFormField(config, {
		controlled: true,
		onFocus: propsOnFocus,
		onBlur: propsOnBlur,
	});

	const otpValue = fieldText(value);
	const length = config.length || 6;
	const firstHalf = Math.ceil(length / 2);
	const secondHalf = length - firstHalf;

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
			<InputOTP
				{...fieldProps}
				maxLength={length}
				value={otpValue}
				onChange={combineHandlers(onChange, propsOnChange)}
				disabled={fieldProps.disabled}
				autoFocus={config.autoFocus}
			>
				<InputOTPGroup className="gap-2">
					{Array.from({ length: firstHalf }).map((_, i) => (
						<InputOTPSlot
							key={i}
							index={i}
							className="border border-gray-300 rounded-md w-10 h-10 text-center"
						/>
					))}
				</InputOTPGroup>
				<InputOTPSeparator />
				<InputOTPGroup className="gap-2">
					{Array.from({ length: secondHalf }).map((_, i) => (
						<InputOTPSlot
							key={i}
							index={i + firstHalf}
							className="border border-gray-300 rounded-md w-10 h-10 text-center"
						/>
					))}
				</InputOTPGroup>
			</InputOTP>
		</FieldGroup>
	);
}
