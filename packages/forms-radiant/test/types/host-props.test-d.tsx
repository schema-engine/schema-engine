/**
 * Compile-time checks that the `se-*` hosts declare their public props.
 * Run via: pnpm check-types (tsconfig.test-types.json)
 */

import { FormField } from '@/elements/form-field';
import { FormStepElement } from '@/components/form-step';
import { SplitScreenSideElement } from '@/components/shells/shells';

export const typed = <FormStepElement stepId="one" />;

// @ts-expect-error -- "stepIdx" is not a prop of the step host
export const misspelled = <FormStepElement stepIdx="one" />;

// @ts-expect-error -- "sideContent" takes a string
export const wrongType = <SplitScreenSideElement sideContent={1} />;

export const fieldWithoutName = <FormField>{null}</FormField>;

// @ts-expect-error -- the control carries the name, so the field takes none
export const fieldWithName = <FormField name="email">{null}</FormField>;
