/** @jsxImportSource react */
import * as z from 'zod/mini';
import { createFormEngine, defineInput, defineStatic, BaseFieldSchema, BaseStaticSchema } from '@schema-engine/forms';
import { fieldText, useFormField } from '@schema-engine/forms-react/hooks';

const TextSchema = z.extend(BaseFieldSchema, { $type: z.literal('text') });

/** A native control: uncontrolled, so a keystroke renders nothing. */
function TextField(config: z.output<typeof TextSchema>) {
	const { defaultValue, error, fieldProps, focusProps, labelProps, errorProps } = useFormField(config);
	return (
		<div>
			<label {...labelProps}>{config.label}</label>
			<input {...fieldProps} {...focusProps} defaultValue={fieldText(defaultValue)} />
			{errorProps && <p {...errorProps}>{error}</p>}
		</div>
	);
}

const RatingSchema = z.extend(BaseFieldSchema, { $type: z.literal('rating'), max: z._default(z.number(), 5) });

/** A component that takes `value` and `onChange`: controlled, so it renders with its value. */
function RatingField(config: z.output<typeof RatingSchema>) {
	const { value, onChange, focusProps, fieldProps, error, errorProps } = useFormField(config, { controlled: true });
	return (
		<div role="radiogroup" aria-label={config.label} {...focusProps}>
			{Array.from({ length: config.max }, (_, index) => index + 1).map((star) => (
				<button
					key={star}
					type="button"
					ref={star === 1 ? fieldProps.ref : undefined}
					aria-pressed={value === star}
					onClick={() => onChange(star)}
				>
					{star}
				</button>
			))}
			{errorProps && <p {...errorProps}>{error}</p>}
		</div>
	);
}

const SubmitSchema = z.extend(BaseStaticSchema, { $type: z.literal('submit') });

function SubmitButton(config: z.output<typeof SubmitSchema>) {
	return <button type="submit">{config.label}</button>;
}

const TextRegistration = defineInput({
	$type: 'text',
	schema: TextSchema,
	render: TextField,
	value: () => z.string(),
	metadata: { name: 'Text', category: 'input' },
});

const RatingRegistration = defineInput({
	$type: 'rating',
	schema: RatingSchema,
	render: RatingField,
	value: ({ max }) => z.number().check(z.int(), z.gte(1), z.lte(max)),
	metadata: { name: 'Rating', category: 'input' },
});

const SubmitRegistration = defineStatic({
	$type: 'submit',
	schema: SubmitSchema,
	render: SubmitButton,
	metadata: { name: 'Submit', category: 'action' },
});

export const engine = createFormEngine({ elements: [TextRegistration, RatingRegistration, SubmitRegistration] });
