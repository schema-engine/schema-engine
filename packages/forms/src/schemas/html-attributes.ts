import * as z from 'zod/mini';
import { refinementParams } from '../lib/validate-form/issues.js';

export const RESERVED_HTML_ATTRIBUTE_KEYS = new Set([
	'$type',
	'name',
	'id',
	'value',
	'defaultValue',
	'checked',
	'defaultChecked',
	'type',
	'disabled',
	'readonly',
	'readOnly',
	'required',
	'className',
	'class',
	'style',
	'ref',
	'key',
	'children',
	'dangerouslySetInnerHTML',
]);

export const HtmlAttributeValueSchema = z.union([z.string(), z.number(), z.boolean()]);

/** The keys of `record` that are reserved control props or event handlers. */
function disallowedHtmlAttributes(record: Record<string, unknown>): string[] {
	return Object.keys(record).filter((key) => RESERVED_HTML_ATTRIBUTE_KEYS.has(key) || /^on[a-z]/i.test(key));
}

export const HtmlAttributesSchema = z
	.record(z.string(), z.optional(HtmlAttributeValueSchema))
	.check(
		z.superRefine((record, ctx) => {
			const keys = disallowedHtmlAttributes(record);
			if (keys.length === 0) return;
			ctx.addIssue({
				code: 'custom',
				input: record,
				message: 'htmlAttributes cannot contain reserved control props or event handlers',
				params: refinementParams('forms/html-attributes', { keys }),
			});
		}),
	)
	.check(z.describe('Extra attributes forwarded to the focusable control (for example data-testid)'));

export type HtmlAttributes = z.infer<typeof HtmlAttributesSchema>;

/**
 * Merges optional field `htmlAttributes` under engine control props (identity, a11y, disabled).
 *
 * @remarks
 * Pass static control props only. Wire event handlers on the JSX node after spreading the result.
 */
export function mergeControlProps<const TControl extends Record<string, unknown>>(
	controlProps: TControl,
	htmlAttributes?: HtmlAttributes | null,
): TControl {
	if (!htmlAttributes) {
		return controlProps;
	}

	const passthrough = Object.fromEntries(
		Object.entries(htmlAttributes).filter((entry): entry is [string, string | number | boolean] => {
			return entry[1] !== undefined;
		}),
	);

	return { ...passthrough, ...controlProps };
}
