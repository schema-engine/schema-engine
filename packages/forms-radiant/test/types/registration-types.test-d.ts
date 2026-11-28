/**
 * The named registrations keep the precise types of the widgets they bind: `value` is required for an input, `render` is the widget
 * itself (so it is a JSX component).
 *
 * Run via: pnpm check-types (tsconfig.test-types.json)
 */

import { expectTypeOf, test } from 'vitest';
import { FormInput } from '@/elements/inputs/form-input';
import { FormMaskedInput } from '@/elements/inputs/form-masked-input';
import { InputElementRegistration, MaskedInputElementRegistration } from '@/registrations/elements';

test('an input registration declares its value, which is a function of its config', () => {
	const config = {} as Parameters<typeof InputElementRegistration.render>[0];

	expectTypeOf(InputElementRegistration.value(config)).not.toBeAny();
});

test('a registration renders with the widget it binds', () => {
	expectTypeOf(InputElementRegistration.render).toEqualTypeOf<typeof FormInput>();
	expectTypeOf(MaskedInputElementRegistration.render).toEqualTypeOf<typeof FormMaskedInput>();
});
