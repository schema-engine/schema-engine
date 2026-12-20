/** The operators that compare numbers: `greater_than`, `less_than` and their `_or_equal` forms. */
export const COMPARISON_OPERATORS = [
	'greater_than',
	'less_than',
	'greater_than_or_equal',
	'less_than_or_equal',
] as const;

const comparisonOperators = new Set<string>(COMPARISON_OPERATORS);

/** Whether `operator` compares numbers: `greater_than`, `less_than` or either of their `_or_equal` forms. */
export const isComparisonOperator = (operator: string): boolean => comparisonOperators.has(operator);

/** Whether text reads as a finite number, as the comparison operators read it. */
export const readsAsNumber = (text: string): boolean => text.trim() !== '' && Number.isFinite(Number(text));
