import type { ConstraintCondition, ReadonlyConstraint } from '../schemas/base-field.js';
import { getValueAtPath } from '../lib/path-values.js';
import { resolveFieldRef } from '../lib/field-ref.js';
import { isEmpty } from '../schemas/validation/empty.js';
import { readsAsNumber } from '../schemas/base-field.js';

/**
 * Result from evaluating constraint logic
 */
export interface ConstraintEvaluationResult {
	shouldShow: boolean;
	shouldDisable: boolean;
	isRequired: boolean;
}

/**
 * Whether one constraint holds for the watched value.
 *
 * @remarks
 * Items compare strictly (`===`, so `1` is not `'1'`). An operator whose watched value is not of the kind it reads
 * (one value for `in`, a list for `contains_any`, text or a list for `contains`) does not hold, and `undefined` and
 * `null` are of no kind. Every `not_` operator is the exact complement of its positive operator. The comparisons are
 * not each other's complement: a source that is not a number (an empty field) holds for none of them, so
 * `greater_than_or_equal: 4` and `less_than: 4` both fail for it. A constraint value of
 * the wrong kind (`in: 'a'`, `contains: ['a']`) is refused by `ConstraintLogicSchema`, not handled here.
 */
function evaluateConstraint(constraint: ConstraintCondition, watchedValue: unknown): boolean {
	const { operator, value } = constraint;

	switch (operator) {
		case 'equals':
			return isEqual(watchedValue, value);
		case 'not_equals':
			return !isEqual(watchedValue, value);
		case 'in':
			return isOneOf(watchedValue, value);
		case 'not_in':
			return !isOneOf(watchedValue, value);
		case 'contains':
			return contains(watchedValue, value);
		case 'not_contains':
			return !contains(watchedValue, value);
		case 'contains_any':
			return Array.isArray(watchedValue) && value.some((item) => watchedValue.includes(item));
		case 'contains_all':
			return Array.isArray(watchedValue) && value.every((item) => watchedValue.includes(item));
		case 'greater_than':
			return toNumber(watchedValue) > toNumber(value);
		case 'less_than':
			return toNumber(watchedValue) < toNumber(value);
		case 'greater_than_or_equal':
			return toNumber(watchedValue) >= toNumber(value);
		case 'less_than_or_equal':
			return toNumber(watchedValue) <= toNumber(value);
		case 'is_empty':
			return isEmpty(watchedValue);
		case 'is_not_empty':
			return !isEmpty(watchedValue);
		default:
			return false;
	}
}

/**
 * Strict equality, with two lists equal when one is a reordering of the other.
 *
 * @remarks
 * Multiset rather than set equality: `['a', 'a']` does not equal `['a']`, so equal lists always have the same length.
 * A choice field never repeats an option, so for its value the two readings agree; set comparison is
 * `contains_all` written both ways.
 */
function isEqual(watched: unknown, value: unknown): boolean {
	if (!Array.isArray(watched) || !Array.isArray(value)) return watched === value;
	if (watched.length !== value.length) return false;
	const rest = [...value];
	return watched.every((item) => {
		const at = rest.indexOf(item);
		if (at === -1) return false;
		rest.splice(at, 1);
		return true;
	});
}

function isOneOf(watched: unknown, list: readonly unknown[]): boolean {
	return !Array.isArray(watched) && list.includes(watched);
}

function contains(watched: unknown, item: unknown): boolean {
	if (Array.isArray(watched)) return watched.includes(item);
	return typeof watched === 'string' && typeof item === 'string' && watched.includes(item);
}

/**
 * A number, or text that reads as one; anything else is `NaN`, so no comparison with it holds.
 *
 * @remarks `Number` alone reads `''`, `null`, `[]` and `false` as `0` and `['5']` as `5`, so an empty field would be
 * greater than `-1`.
 */
function toNumber(value: unknown): number {
	if (typeof value === 'number') return value;
	if (typeof value === 'string' && readsAsNumber(value)) return Number(value);
	return Number.NaN;
}

/**
 * Resolves an authored constraint field against the scope of the field declaring it.
 *
 * @remarks
 * Alias of {@link resolveFieldRef}. Constraints and cross-field validation ask the
 * same question of an authored name — "what does `accountType` mean, written on
 * `contacts.0.email`?" — so they must answer it identically. The implementation
 * lives in `lib/field-ref` because neither subsystem owns it.
 */
export const resolveConstraintPath = resolveFieldRef;

/**
 * Whether one condition holds for the form's values, as a field's own `show`, `hide`, `enable`, `disable` and
 * `require` constraints decide it.
 *
 * @remarks
 * For a host that builds its own rule on a form's answers and wants the operators of a constraint, with the same edge
 * rules: `condition.field` is resolved against `fieldPath` like a constraint's, and the operator reads the value at
 * that path. A full constraint is accepted, and its `$type` is ignored.
 */
export function constraintHolds(
	condition: ConstraintCondition,
	values: Record<string, unknown>,
	fieldPath?: string,
): boolean {
	return evaluateConstraint(condition, getValueAtPath(values, resolveConstraintPath(condition.field, fieldPath)));
}

/**
 * Every value path a constraint set depends on, in declaration order.
 *
 * @remarks
 * Renderers need the list separately from evaluation so they can react to exactly
 * those paths: React subscribes to them, and Radiant's `se-constraint` compares only
 * their values to skip evaluation when an unrelated field changes.
 */
export function resolveConstraintPaths(constraints: readonly ReadonlyConstraint[] = [], fieldPath?: string): string[] {
	return constraints.map((constraint) => resolveConstraintPath(constraint.field, fieldPath));
}

export interface EvaluateConstraintsInput {
	constraints?: readonly ReadonlyConstraint[];
	/** Nested value tree for the whole form. Paths are read with {@link getValueAtPath}. */
	values: Record<string, unknown>;
	/** Path of the field declaring the constraints; scopes sibling lookups. */
	fieldPath?: string;
	baseRequired?: boolean;
}

/**
 * Evaluates a field's constraints against the form's value tree.
 *
 * @remarks
 * Resolution and evaluation are deliberately one call: when they were separate,
 * each renderer had to reproduce the "map authored field name to value path" step
 * itself, and they drifted. Callers pass the value tree, not a pre-resolved map.
 *
 * Multiple `show` constraints are OR'ed, then any matching `hide` wins. `enable`
 * disables when its condition is *not* met. `require` is OR'ed with `baseRequired`.
 */
export function evaluateConstraints({
	constraints = [],
	values,
	fieldPath,
	baseRequired = false,
}: EvaluateConstraintsInput): ConstraintEvaluationResult {
	const fieldValues: Record<string, unknown> = {};
	for (const constraint of constraints) {
		fieldValues[constraint.field] = getValueAtPath(values, resolveConstraintPath(constraint.field, fieldPath));
	}

	return evaluateResolvedConstraints(constraints, fieldValues, baseRequired);
}

/**
 * Evaluates constraints against values already keyed by authored field name.
 *
 * @remarks
 * Separate from {@link evaluateConstraints} for callers that subscribe to paths
 * themselves and therefore hold the values keyed by name, not a value tree.
 */
export function evaluateResolvedConstraints(
	constraints: readonly ReadonlyConstraint[] = [],
	fieldValues: Record<string, unknown>,
	baseRequired = false,
): ConstraintEvaluationResult {
	return {
		shouldShow: evaluateVisibility(constraints, fieldValues),
		shouldDisable: evaluateDisabled(constraints, fieldValues),
		isRequired: evaluateRequired(constraints, fieldValues, baseRequired),
	};
}

function evaluateVisibility(constraints: readonly ReadonlyConstraint[], fieldValues: Record<string, unknown>): boolean {
	if (constraints.length === 0) return true;

	const showConstraints = constraints.filter((c) => c.$type === 'show');
	const hideConstraints = constraints.filter((c) => c.$type === 'hide');

	if (showConstraints.length > 0) {
		const anyShow = showConstraints.some((constraint) =>
			evaluateConstraint(constraint, fieldValues[constraint.field]),
		);

		if (!anyShow) return false;
	}

	if (hideConstraints.length > 0) {
		const anyHide = hideConstraints.some((constraint) =>
			evaluateConstraint(constraint, fieldValues[constraint.field]),
		);

		if (anyHide) return false;
	}

	return true;
}

function evaluateDisabled(constraints: readonly ReadonlyConstraint[], fieldValues: Record<string, unknown>): boolean {
	return constraints.some((constraint) => {
		const conditionMet = evaluateConstraint(constraint, fieldValues[constraint.field]);

		switch (constraint.$type) {
			case 'disable':
				return conditionMet;
			case 'enable':
				return !conditionMet;
			default:
				return false;
		}
	});
}

function evaluateRequired(
	constraints: readonly ReadonlyConstraint[],
	fieldValues: Record<string, unknown>,
	baseRequired: boolean,
): boolean {
	const hasRequireAction = constraints.some(
		(constraint) => constraint.$type === 'require' && evaluateConstraint(constraint, fieldValues[constraint.field]),
	);

	return baseRequired || hasRequireAction;
}
