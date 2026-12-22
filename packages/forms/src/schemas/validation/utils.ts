import * as z from 'zod/mini';
import type { ParsePayload } from 'zod/v4/core';
import type { AsyncAnswerCache, CheckSignal, ValidationScope, ValidationRule, BaseValidationRule } from './types.js';
import type { BaseField } from '../base-field.js';
import type { ValidationRegistry } from './validation-registry.js';
import { getListBounds, walkLeafFields } from '../../lib/field-scope.js';
import { getElementContainerKind } from '../../lib/normalized-form-config.js';
import { resolveFieldRef } from '../../lib/field-ref.js';
import { getValueAtPath } from '../../lib/path-values.js';
import { createDebounceScope } from '../../lib/debounce.js';
import { isBlank } from './empty.js';
import { logger } from '../../lib/logger.js';
import { zodParsing } from '../../lib/zod-parsing.js';
import type { DebounceScope } from '../../lib/debounce.js';

type ValidationRuleType = ValidationRule | BaseValidationRule;

interface ValidationElement {
	$type?: string;
	name?: string;
	rules?: ValidationRuleType[];
}

interface FieldConfigElement extends BaseField {
	id: string;
}

type FormElement = ValidationElement | FieldConfigElement;

export type ValidatableField = {
	path: string;
	rules: ReadonlyArray<BaseValidationRule>;
};

/**
 * Whether `rules` hold a blocking `required` rule.
 *
 * @remarks
 * A `required` rule with `severity: 'warning'` is advice: it reports a warning and never refuses a submission, so
 * it does not make the field required. The submission schema keeps the key optional, a `require` constraint still
 * adds the blocking rule, format rules read the field as optional, and renderers show no required marker or
 * `aria-required` for it, since the form submits without a value.
 */
export function isFieldRequired(
	rules?: ReadonlyArray<{ readonly $type: string; readonly severity?: unknown }>,
): boolean {
	return rules?.some((rule) => rule.$type === 'required' && rule.severity !== 'warning') ?? false;
}

/**
 * A rule an element derives from one of its attributes: a hard bound that no authored rule can loosen.
 *
 * @remarks `heldBy` says whether an authored rule of the same `$type` holds the value at least as tightly, so it
 * stands in for the derived rule. Each derivation knows its own order: a lower bound is held by a greater or equal
 * value, an upper bound by a smaller or equal one.
 */
export interface DerivedRule {
	readonly rule: BaseValidationRule;
	/** The attribute the rule comes from, as a warning names it. */
	readonly attribute: string;
	readonly heldBy: (authored: BaseValidationRule) => boolean;
}

/** The elements a looser authored rule was already reported for, so each is named once. */
const reportedLooser = new WeakSet<object>();

/**
 * Authored rules with the rules an element derives from its attributes, which are blocking hard bounds.
 *
 * @remarks
 * An authored blocking rule of the same `$type` that is equal or tighter subsumes a derived rule: one rule is left,
 * with the author's message and id, and one issue is reported. A looser one cannot relax it: the derived rule is kept
 * beside it, and a warning names the element and the attribute, once per element. A `warning` rule never subsumes a
 * derived rule; it runs in addition.
 */
export function mergeDerivedRules<TRule extends BaseValidationRule>(
	element: { readonly name?: string; readonly id?: string },
	authored: readonly TRule[],
	derived: readonly DerivedRule[],
): TRule[] {
	const merged = [...authored];
	for (const { rule, attribute, heldBy } of derived) {
		const rivals = authored.filter((other) => other.$type === rule.$type && other.severity !== 'warning');
		if (rivals.some(heldBy)) continue;
		if (rivals.length > 0 && !reportedLooser.has(element)) {
			reportedLooser.add(element);
			logger.warn(
				`The '${rule.$type}' rule of '${element.name ?? element.id ?? '(unnamed)'}' is looser than its '${attribute}' attribute, which still holds.`,
			);
		}
		merged.push(rule as TRule);
	}
	return merged;
}

/** Whether `authored` is a number rule whose `value` passes `holds`. */
export const valueHolds = (authored: BaseValidationRule, holds: (value: number) => boolean): boolean =>
	typeof authored.value === 'number' && holds(authored.value);

/**
 * The rules a list container's `minItems` and `maxItems` attributes derive.
 *
 * @remarks A `minItems` of `0` bounds nothing, so it derives no rule.
 */
function listBoundRules(element: object): DerivedRule[] {
	if (getElementContainerKind(element) !== 'array') return [];
	const { minItems, maxItems } = getListBounds(element);
	return [
		...(minItems
			? [
					{
						rule: { $type: 'minItems' as const, value: minItems },
						attribute: 'minItems',
						heldBy: (authored: BaseValidationRule) => valueHolds(authored, (value) => value >= minItems),
					},
				]
			: []),
		...(maxItems === undefined
			? []
			: [
					{
						rule: { $type: 'maxItems' as const, value: maxItems },
						attribute: 'maxItems',
						heldBy: (authored: BaseValidationRule) => valueHolds(authored, (value) => value <= maxItems),
					},
				]),
	];
}

/**
 * Configured rules plus any `defaultFor` rules registered for the field `$type`, and the rules derived from its
 * attributes.
 *
 * @remarks
 * A rule the element configures wins over a `defaultFor` rule of the same `$type`. The derived rules are the bounds
 * of a list container (`containerKind: 'array'`, whatever its `$type`): its `minItems` and `maxItems` attributes,
 * merged by {@link mergeDerivedRules}, so a rule can tighten or word them but never loosen them. The submission
 * schema reads its bounds from here too, so it holds a list to the bound validation does.
 *
 * `defaultFor` rules are stored as `{ $type }` and asserted as `TRule` because every validation rule in the union is
 * identified by `$type` alone.
 */
export function getValidationRulesForElement<TRule extends BaseValidationRule>(
	element: {
		$type?: string;
		name?: string;
		id?: string;
		rules?: readonly TRule[];
	},
	registry: ValidationRegistry,
): ReadonlyArray<TRule> | undefined {
	const configured = element.rules;
	const defaults = element.$type ? registry.getDefaultRulesForFieldType(element.$type) : [];
	const derived = listBoundRules(element);
	if (defaults.length === 0 && derived.length === 0) {
		return configured;
	}

	const merged: TRule[] = [...(configured ?? [])];
	for (const rule of defaults) {
		if (!merged.some((existing) => existing.$type === rule.$type)) {
			merged.push(rule as TRule);
		}
	}

	return mergeDerivedRules(element, merged, derived);
}

/**
 * Leaf fields with validation rules, using composed paths (`address.street`).
 * Array indices are expanded later against live values.
 */
export function collectValidatableFields(
	elements: readonly object[],
	basePath: string,
	registry: ValidationRegistry,
): ValidatableField[] {
	const fields: ValidatableField[] = [];

	for (const { path, element } of walkLeafFields(elements, basePath)) {
		const rules = getValidationRulesForElement(
			element as { $type?: string; rules?: ReadonlyArray<BaseValidationRule> },
			registry,
		);
		if (rules?.length) {
			fields.push({ path, rules });
		}
	}

	return fields;
}

export interface ValidationContextInput {
	/** Nested value tree for the whole form. Renderers holding flat values expand them first. */
	values?: Record<string, unknown>;
	/** Rendered path of the field being validated, e.g. `contacts.0.email`. */
	fieldPath?: string;
	/** Reuse keyed async validation state across calls when the caller owns its lifetime. */
	debounceScope?: DebounceScope;
	/** Reuse the answers of the async rules across calls when the caller owns their lifetime: see {@link AsyncAnswerCache}. */
	answerCache?: AsyncAnswerCache;
	/** Whether the field's element counts `false` as no answer: see {@link ValidationContext.falseIsUnanswered}. */
	falseIsUnanswered?: boolean;
	/** Ends the check's requests when it aborts: see {@link ValidationContext.signal}. A function is called once, when the signal is first read. */
	signal?: CheckSignal;
}

/**
 * Builds the context handed to every validation handler.
 *
 * @remarks
 * The values and the field path default so a caller with no cross-field rules — a unit test, or a
 * schema generated without values — can still satisfy the required argument.
 * An empty context resolves every reference to `undefined`, which cross-field
 * rules treat as "not filled in" rather than as a match.
 */
export function createValidationContext({
	values = {},
	fieldPath = '',
	debounceScope,
	answerCache,
	falseIsUnanswered,
	signal,
}: ValidationContextInput = {}): ValidationScope {
	const scope: ValidationScope = {
		values,
		fieldPath,
		resolve: (fieldRef) => getValueAtPath(values, resolveFieldRef(fieldRef, fieldPath)),
		debounceScope: debounceScope ?? createDebounceScope(),
		answerCache: answerCache ?? new Map(),
		...(falseIsUnanswered ? { falseIsUnanswered } : {}),
		...(typeof signal === 'function' ? {} : signal ? { signal } : {}),
	};
	if (typeof signal !== 'function') return scope;
	let made: AbortSignal | undefined;
	return Object.defineProperty(scope, 'signal', {
		enumerable: true,
		configurable: true,
		get: () => (made ??= signal()),
	});
}

/**
 * The categories of rule that judge the shape of a value rather than whether there is one.
 *
 * @remarks `number` is one: as HTML skips the range and step checks of an empty number input, a `min`, `max` or `step`
 * rule passes an optional field left blank.
 */
const FORMAT_CATEGORIES: ReadonlySet<string> = new Set(['string', 'date', 'number']);

/**
 * Lets a format rule pass an empty value (`undefined`, `null` or `''`), and, when the field is required,
 * anything `required` counts as empty: text of only whitespace and invisible characters too.
 *
 * @remarks
 * Whether a value is present is the `required` rule's question, so an optional field left blank has no
 * shape to check, as in a native `<input type="email">`. On a required field `required` counts
 * such text as empty, so the format rule skips it as well and `required` reports alone; on an
 * optional field the format rule still checks it, so a trimming `minLength` rejects ten spaces. A filled value
 * runs the rule's schema once ({@link zodParsing}), and stays the one given, whatever that schema would make of it.
 */
function skippingEmpty(rule: z.ZodMiniType, required: boolean, falseIsUnanswered?: boolean): z.ZodMiniType {
	const isEmpty = required
		? (value: unknown) => isBlank(value, falseIsUnanswered)
		: (value: unknown) => value === undefined || value === null || value === '';
	return zodParsing((payload, context) => {
		if (isEmpty(payload.value)) return payload;
		const raise = ({ issues }: ParsePayload) => {
			payload.issues.push(...issues);
			return payload;
		};
		const result = rule._zod.run({ value: payload.value, issues: [] }, context);
		return result instanceof Promise ? result.then(raise) : raise(result);
	});
}

/**
 * Combines a field's rules into one Zod Mini schema.
 *
 * @remarks
 * A rule of the `string`, `date` or `number` category (email, url, pattern, minLength, phone, min and the other formats,
 * including a consumer's registrations in those categories) passes an empty value, so an optional field
 * can be left blank; `required` is what rejects it. When the field is required they also pass
 * text of only whitespace and invisible characters, which `required` rejects. Rules of other categories, such as `minItems`, are
 * unchanged.
 *
 * A rule that cannot be built throws `ValidationRuleError`; it is never skipped.
 *
 * `required` says whether the field is required, and defaults to whether `rules` holds a `required` rule;
 * a caller that builds one rule at a time passes it for the whole field.
 *
 * `context` is required. Callers with no form values to offer pass
 * `createValidationContext()` explicitly, so omitting the form context is a
 * decision in the diff rather than an accident nobody notices until a
 * cross-field rule silently passes.
 */
export function createZodSchemaFromRules(
	rules: ReadonlyArray<ValidationRuleType> = [],
	context: ValidationScope,
	registry: ValidationRegistry,
	{ required = isFieldRequired(rules) }: { required?: boolean } = {},
): z.ZodMiniType {
	if (!rules.length) {
		return z.unknown();
	}

	const schemas: z.ZodMiniType[] = [];
	for (const rule of rules) {
		const ruleSchema = registry.createSchema(rule as ValidationRule, context);
		const category = registry.get(rule.$type)?.category;
		schemas.push(
			category && FORMAT_CATEGORIES.has(category)
				? skippingEmpty(ruleSchema, required, context.falseIsUnanswered)
				: ruleSchema,
		);
	}

	let combinedSchema = schemas[0];
	for (let i = 1; i < schemas.length; i++) {
		combinedSchema = z.intersection(combinedSchema, schemas[i]);
	}

	return combinedSchema;
}

export function generateFormSchema(elements: FormElement[], registry: ValidationRegistry) {
	const schemaFields: Record<string, z.ZodMiniType> = {};

	for (const element of elements) {
		if (!element.name) continue;

		const rules = getValidationRulesForElement(element, registry);
		if (!rules?.length) continue;

		schemaFields[element.name] = createZodSchemaFromRules(
			rules,
			createValidationContext({ fieldPath: element.name }),
			registry,
		);
	}

	return z.object(schemaFields);
}
