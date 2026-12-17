import type { InputFieldConfig } from '@schema-engine/forms/default-elements';
import { RuiFieldError } from '@ecopages/radiant-ui/field';
import { RuiInput } from '@ecopages/radiant-ui/input';
import { jsx, jsxs } from '@ecopages/jsx/jsx-runtime';
import { FormField } from '@/elements/form-field';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

export const AUTHORED_ERROR = 'Authored error';

/** Binds the same custom field on the server and in the browser. */
export function createServerErrorsTestEngine(authoredError?: string) {
	const elements = schemaFormRegistrations.map((registration) =>
		registration.$type === 'input' && authoredError !== undefined
			? {
					...registration,
					render: (field: InputFieldConfig) =>
						jsxs(FormField, {
							...(field.name === 'email' ? { error: authoredError, invalid: true } : {}),
							children: [jsx(RuiInput, { name: field.name }), jsx(RuiFieldError, {})],
						}),
				}
			: registration,
	);
	return createRadiantFormEngine({ elements });
}
