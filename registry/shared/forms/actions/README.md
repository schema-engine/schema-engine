# Form action elements

The submit button that `shadcn add` copies into your app, shared by the Base UI, Radix and React Aria ports. It is three files: `submit-button.types.ts` (re-exports the element contract's schema and type from `@schema-engine/forms/default-elements`), `submit-button.tsx` and `submit-button.registration.ts`.

## Submit Button

`$type: 'submit'` submits the form. While the form validates or submits, it is disabled, sets `aria-busy="true"` and reads "Submitting...".

### Configuration

```typescript
{
	$type: 'submit',
	name: 'submitBtn', // Optional: the button's HTML name; a static element holds no value, so it is not submitted
	label: 'Submit Form', // Button text
	disabled: false, // Optional: disable button
	className: 'custom-class', // Optional: classes on the button
}
```

### Usage Example

Install `schema-form`, or the two items this example uses:

```bash
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-engine-form-submit-button schema-engine/schema-engine/schema-engine-form-input
```

```typescript
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { createFormEngine } from '@schema-engine/forms';

const engine = createFormEngine({ elements: [InputElementRegistration, SubmitButtonElementRegistration] });

// In your form config
const formConfig = {
	id: 'contact',
	steps: [
		{
			id: 'details',
			title: 'Details',
			elements: [
				{
					$type: 'input',
					name: 'email',
					label: 'Email',
					// ... other config
				},
				{
					$type: 'submit',
					label: 'Send Email',
				},
			],
		},
	],
};
```

The submit element takes `grid` and `style` as a field does. Without `grid` the button is a plain child of its grid, so it keeps the full row of a subgrid.

### Conditional Display

Show submit button based on conditions:

```typescript
{
	$type: 'submit',
	name: 'submit',
	label: 'Complete Registration',
	constraints: [
		{
			field: 'agreeToTerms',
			operator: 'equals',
			value: true,
			$type: 'show',
		},
	],
}
```

### Standalone Usage

`SubmitButton` reads the submission state with `useFormContext`, so it renders only inside a form that `FormRenderer` or `FormProvider` renders, such as a child of `FormRenderer`:

```tsx
import { FormRenderer } from '@schema-engine/forms-react';
import { SubmitButton } from '@/components/schema-engine/forms/actions/submit-button';
import { engine, formConfig } from './form';

export function MyForm() {
	return (
		<FormRenderer engine={engine} config={formConfig}>
			<SubmitButton $type="submit" label="Save Changes" onClick={() => console.log('Clicked')} />
		</FormRenderer>
	);
}
```

## See Also

- [Form elements](../README.md)
- [Input Elements](../inputs/README.md)
