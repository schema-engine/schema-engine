import { RuiTextarea } from '@ecopages/radiant-ui/textarea';
import { FieldGroup } from '../field-group.js';
import type { TextareaFieldProps } from './form-textarea.types.js';

export function FormTextarea(config: TextareaFieldProps) {
	return (
		<FieldGroup config={config}>
			<RuiTextarea
				id={config.id}
				name={config.name}
				placeholder={config.placeholder}
				rows={config.rows}
				cols={config.cols}
				wrap={config.wrap}
				spellcheck={config.spellCheck}
				style={{ fontFamily: 'inherit', resize: config.resize }}
				disabled={config.disabled}
				readonly={config.readOnly}
			>
				{typeof config.defaultValue === 'string' ? config.defaultValue : undefined}
			</RuiTextarea>
		</FieldGroup>
	);
}
