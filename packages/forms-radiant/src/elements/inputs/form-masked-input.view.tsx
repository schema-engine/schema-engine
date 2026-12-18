import { FieldGroup } from '../field-group.js';
import type { MaskedInputFieldProps } from './form-masked-input.types.js';

/** The tag of the host the field prints and the module of `form-masked-input` defines. */
export const MASKED_INPUT_TAG = 'se-masked-input';

const Host = MASKED_INPUT_TAG;

export function FormMaskedInput(config: MaskedInputFieldProps) {
	return (
		<FieldGroup config={config}>
			<Host
				name={config.name}
				placeholder={config.placeholder}
				disabled={config.disabled}
				readOnly={Boolean(config.readOnly)}
				inputId={config.id ?? ''}
				mask={config.mask}
				unmask={Boolean(config.unmask)}
				definitions={config.definitions}
				autoComplete={config.autoComplete ?? ''}
				inputMode={config.inputMode ?? ''}
				autoFocus={Boolean(config.autoFocus)}
				value={typeof config.defaultValue === 'string' ? config.defaultValue : ''}
			/>
		</FieldGroup>
	);
}
