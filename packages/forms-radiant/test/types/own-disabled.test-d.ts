import { expectTypeOf, test } from 'vitest';
import type { FieldGroup } from '@/elements/field-group';
import type { FormField } from '@/elements/form-field';
import type { FormArrayElements } from '@/elements/inputs/form-array-elements';
import type { FormFieldSet } from '@/elements/inputs/form-fieldset';
import type { InputElementRegistration } from '@/elements/inputs/form-input.registration';

test('a renderer says a disabled state of its own', () => {
	expectTypeOf<Parameters<typeof InputElementRegistration.render>[0]>().toHaveProperty('ownDisabled');
	expectTypeOf<Parameters<typeof FieldGroup>[0]['config']>().toHaveProperty('ownDisabled');
	expectTypeOf<Parameters<typeof FormField>[0]>().toHaveProperty('ownDisabled');
	expectTypeOf<Parameters<typeof FormArrayElements>[0]>().toHaveProperty('ownDisabled');
	expectTypeOf<Parameters<typeof FormFieldSet>[0]>().toHaveProperty('ownDisabled');
});
