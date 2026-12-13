import * as z from 'zod/mini';
import { HtmlAttributesSchema } from './html-attributes.js';
import { AppearanceConfigSchema, ElementGridConfigSchema } from '@schema-engine/layout';
import { BaseValidationRuleSchema } from './validation/index.js';
import type { DeepReadonly } from '../lib/deep-readonly.js';
import { refinementParams } from '../lib/validate-form/issues.js';

/**
 * Inline style: CSS custom properties only, keyed `--name`, with string or number values.
 *
 * @remarks
 * Custom properties are the one style shape that means the same in every renderer: React reads
 * `style` as camelCase `CSSProperties` and Radiant as a plain record, so a named CSS property such as
 * `maxWidth` would render differently, and it could not be written portably in JSON or YAML.
 * Styling beyond custom properties goes through `className` or the form's `appearance`.
 *
 * A string value may not contain `;`, `{` or `}`: renderers write the value into a declaration, so
 * those characters would let one entry carry further declarations once the markup is server rendered.
 */
export const RendererStyleSchema = z.record(z.string(), z.union([z.string(), z.number()])).check(
	z.superRefine((style, ctx) => {
		for (const [key, value] of Object.entries(style)) {
			if (!key.startsWith('--')) {
				ctx.addIssue({
					code: 'custom',
					input: style,
					path: [key],
					message: `style accepts CSS custom properties only: '${key}' must start with '--'.`,
					params: refinementParams('forms/style-key', { key }),
				});
			} else if (key.length === 2) {
				ctx.addIssue({
					code: 'custom',
					input: style,
					path: [key],
					message: `style accepts CSS custom properties only: the name after '--' must not be empty.`,
					params: refinementParams('forms/style-key', { key }),
				});
			}
			if (typeof value === 'string' && /[;{}]/.test(value)) {
				ctx.addIssue({
					code: 'custom',
					input: style,
					path: [key],
					message: `style '${key}' must be a single value: it cannot contain ';', '{' or '}', which would start another declaration.`,
					params: refinementParams('forms/style-value', { key, value }),
				});
			}
		}
	}),
);

export type RendererStyle = z.infer<typeof RendererStyleSchema>;

const EQUALITY_OPERATORS = ['equals', 'not_equals'] as const;
const LIST_OPERATORS = ['in', 'not_in', 'contains_any', 'contains_all'] as const;
const COMPARISON_OPERATORS = ['greater_than', 'less_than', 'greater_than_or_equal', 'less_than_or_equal'] as const;
const EMPTY_OPERATORS = ['is_empty', 'is_not_empty'] as const;
const OPERATORS = [
	...EQUALITY_OPERATORS,
	...LIST_OPERATORS,
	'contains',
	'not_contains',
	...COMPARISON_OPERATORS,
	...EMPTY_OPERATORS,
];

const ITEM_ERROR = 'An item is text, a number or a boolean.';

/** One item a constraint compares: what an option's value can be. */
const constraintItem = (error = ITEM_ERROR) => z.union([z.string(), z.number(), z.boolean()], { error });

const comparisonOperators = new Set<string>(COMPARISON_OPERATORS);

/** Whether `operator` compares numbers: `greater_than`, `less_than` or either of their `_or_equal` forms. */
export const isComparisonOperator = (operator: string): boolean => comparisonOperators.has(operator);

/** Whether text reads as a finite number, as the comparison operators read it. */
export const readsAsNumber = (text: string): boolean => text.trim() !== '' && Number.isFinite(Number(text));

/** The value of `contains` and `not_contains`: one item, with the list operator to use instead when it is a list. */
const containedItem = (operator: string, listOperator: string) =>
	constraintItem(
		`Operator '${operator}' takes one value (text, a number or a boolean): an item of a list or a substring of text. For 'the value is one of these', use '${listOperator}' with the list.`,
	);

/**
 * A constraint, discriminated by `operator`, which decides the kind of `value`.
 *
 * @remarks
 * `in`, `not_in`, `contains_any` and `contains_all` take a list; `contains` and `not_contains` take one item, so the
 * former `contains: [...]` ("is one of") is an authoring error naming `in` instead of a silent change of meaning.
 * `equals` and `not_equals` take an item, `null` or a list of items; the comparisons a number or text that reads as
 * one; the empty checks no value. A value no operator could ever match (an object, a list of lists) is refused. The
 * semantics are on `evaluateConstraint`.
 */
function constraintSchema<const Types extends readonly [string, ...string[]]>(types: Types) {
	const base = {
		field: z
			.string()
			.check(
				z.describe(
					"The source field. A bare name is a sibling of the element that declares the constraint, a dotted name is a path from the form root, and a name that starts with '$.' is anchored at the root.",
				),
			),
		$type: z.enum(types),
	};
	return z.discriminatedUnion(
		'operator',
		[
			z.strictObject({
				...base,
				operator: z.enum(EQUALITY_OPERATORS),
				value: z.union([constraintItem(), z.null(), z.array(constraintItem())], {
					error: "Operators 'equals' and 'not_equals' take text, a number, a boolean, null or a list of those.",
				}),
			}),
			z.strictObject({
				...base,
				operator: z.enum(LIST_OPERATORS),
				value: z.array(constraintItem(), {
					error: `Operators ${LIST_OPERATORS.map((operator) => `'${operator}'`).join(', ')} take a list of values.`,
				}),
			}),
			z.strictObject({ ...base, operator: z.literal('contains'), value: containedItem('contains', 'in') }),
			z.strictObject({
				...base,
				operator: z.literal('not_contains'),
				value: containedItem('not_contains', 'not_in'),
			}),
			z.strictObject({
				...base,
				operator: z.enum(COMPARISON_OPERATORS),
				value: z.union([z.number(), z.string().check(z.refine(readsAsNumber))], {
					error: `Operators ${COMPARISON_OPERATORS.map((operator) => `'${operator}'`).join(', ')} take a number, or text that reads as one.`,
				}),
			}),
			z.strictObject({ ...base, operator: z.enum(EMPTY_OPERATORS), value: z.optional(z.unknown()) }),
		],
		{ error: `Expected one of ${OPERATORS.join(', ')}.` },
	);
}

export const ConstraintLogicSchema = constraintSchema(['show', 'hide', 'enable', 'disable', 'require']);

/**
 * A step's constraint: the field constraint restricted to `show` and `hide`.
 *
 * @remarks
 * A step a constraint hides is skipped. Enabling, disabling and requiring apply to a field, not a step.
 */
export const StepConstraintSchema = constraintSchema(['show', 'hide']);

/**
 * The keys every element config takes, which each element's schema extends with its own.
 *
 * @remarks
 * The object is strict, and `z.extend` keeps it strict, so an element config built on it refuses a key it does not
 * declare: a misspelled or wrong-cased key such as `readonly` is the issue `forms/unknown-element-key`. Keys follow the DOM and React property names (`readOnly`, `autoComplete`). A custom element that wants an
 * open config spreads the shape instead: `z.looseObject({ ...BaseFieldSchema.shape, ... })`. Extend it with
 * `z.extend`, never `z.intersection`, which holds every key of the other side to this strict object.
 */
export const BaseFieldSchema = z.strictObject({
	name: z.string().check(z.describe('Form field name used for form submission')),
	id: z.optional(z.string()).check(z.describe('HTML element ID')),
	$type: z.string().check(z.describe('Field component identifier')),

	label: z.optional(z.string()).check(z.describe('Display label for the field')),
	description: z.optional(z.string()).check(z.describe('Help text or description')),
	placeholder: z.optional(z.string()).check(z.describe('Placeholder text')),

	disabled: z.optional(z.boolean()).check(z.describe('Whether the field is disabled')),
	readOnly: z.optional(z.boolean()).check(z.describe('Whether the field is read-only')),
	/**
	 * Field values are element-specific and may be unconstrained in the shared schema.
	 * @remarks The registered element schema validates configuration; field-value rules validate submitted values.
	 */
	defaultValue: z.optional(z.any()).check(z.describe('Default value for the field')),

	rules: z.optional(z.array(BaseValidationRuleSchema)).check(z.describe('Validation rules')),

	className: z.optional(z.string()).check(z.describe('CSS class name')),
	style: z.optional(RendererStyleSchema).check(z.describe('CSS custom properties')),
	appearance: z.optional(AppearanceConfigSchema).check(z.describe('Named appearance values, one per axis')),
	htmlAttributes: z.optional(HtmlAttributesSchema),

	grid: z.optional(ElementGridConfigSchema).check(z.describe('Grid positioning configuration')),

	constraints: z.optional(z.array(z.lazy(() => ConstraintLogicSchema))).check(z.describe('Conditional logic rules')),
});

/**
 * The keys every display-only element config takes: {@link BaseFieldSchema} with `name` optional.
 *
 * @remarks
 * A static element holds no value, so it needs no name. The engine keys one without a name by its `id` for its
 * constraints, and a renderer gives it no name attribute. An input and a container extend `BaseFieldSchema` instead,
 * which requires `name`.
 */
export const BaseStaticSchema = z.extend(BaseFieldSchema, {
	name: z.optional(z.string()).check(z.describe('Optional name of a display-only element, which holds no value')),
});

/**
 * Type definitions
 */
export type BaseField = z.infer<typeof BaseFieldSchema>;
export type BaseFieldInput = z.input<typeof BaseFieldSchema>;
/** The keys of any element: {@link BaseField} with `name` optional, as a static element may leave it out. */
export type BaseStaticField = z.infer<typeof BaseStaticSchema>;
export type BaseStaticFieldInput = z.input<typeof BaseStaticSchema>;
export type ConstraintLogic = z.infer<typeof ConstraintLogicSchema>;
export type StepConstraint = z.infer<typeof StepConstraintSchema>;
/** A constraint as the engine reads it: an authored one, or one of a normalized (deeply read-only) config. */
export type ReadonlyConstraint = DeepReadonly<ConstraintLogic>;
/**
 * One condition of a constraint: a {@link ReadonlyConstraint} without its `$type`.
 *
 * @remarks
 * `Omit` is applied to each operator's variant, so `operator` still decides the kind of `value`. A full constraint is
 * assignable to it, so a host can pass one it already holds.
 */
export type ConstraintCondition = ReadonlyConstraint extends infer Variant
	? Variant extends unknown
		? Omit<Variant, '$type'>
		: never
	: never;
