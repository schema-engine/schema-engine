import { RuiCheckboxGroup } from '@ecopages/radiant-ui/checkbox-group';
import { FormField } from '@/elements/form-field';

/** A required group an application builds around `FormField`, saying `requiredText` when it passes one. */
export const requiredGroup = (requiredText?: string) =>
	FormField({
		required: true,
		requiredText,
		children: RuiCheckboxGroup({ name: 'terms', options: [{ value: 'yes', label: 'Yes' }] }),
	});
