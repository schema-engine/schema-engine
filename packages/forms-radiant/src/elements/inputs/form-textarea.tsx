import { RuiTextarea } from '@ecopages/radiant-ui/textarea';
import { FieldGroup } from '../field-group.js';
import type { TextareaFieldProps } from './form-textarea.types.js';

/**
 * @remarks
 * The start value is the text of the textarea, which the HTML parser reads with every CRLF and CR as LF and then
 * drops one leading line break. A textarea's value always uses LF (a post writes CRLF), so the text is passed with
 * LF only, and a start value that opens with a break keeps it.
 */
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
				{typeof config.defaultValue === 'string' ? config.defaultValue.replace(/\r\n?/g, '\n') : undefined}
			</RuiTextarea>
		</FieldGroup>
	);
}
