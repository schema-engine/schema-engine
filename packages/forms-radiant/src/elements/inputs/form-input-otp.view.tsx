import { FieldGroup } from '../field-group.js';
import type { InputOTPFieldProps } from './form-input-otp.types.js';

/** The tag of the host the field prints and the module of `form-input-otp` defines. */
export const INPUT_OTP_TAG = 'se-input-otp';

const Host = INPUT_OTP_TAG;

export function FormInputOTP(config: InputOTPFieldProps) {
	return (
		<FieldGroup config={config}>
			<Host
				name={config.name}
				length={config.length ?? 6}
				allowedCharacters={config.allowedCharacters ?? 'numeric'}
				disabled={config.disabled}
				defaultValue={typeof config.defaultValue === 'string' ? config.defaultValue : undefined}
				readOnly={Boolean(config.readOnly)}
			/>
		</FieldGroup>
	);
}
