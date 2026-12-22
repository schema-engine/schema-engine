import type { FormStateIssue } from './types.js';

/** The issues of one path in one source. */
export type Issues = readonly FormStateIssue[];

export const NO_ISSUES: Issues = Object.freeze([]);

interface IssueParts {
	readonly ruleId?: string;
	readonly params?: Readonly<Record<string, unknown>>;
	readonly message?: string;
}

export const issue = (type: string, source: FormStateIssue['source'], parts: IssueParts = {}): FormStateIssue =>
	Object.freeze({
		type,
		source,
		...(parts.ruleId === undefined ? {} : { ruleId: parts.ruleId }),
		...(parts.params === undefined ? {} : { params: parts.params }),
		...(parts.message === undefined ? {} : { message: parts.message }),
	});

export const sameParams = (a: unknown, b: unknown): boolean =>
	Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);

const sameIssue = (a: FormStateIssue, b: FormStateIssue): boolean =>
	a.type === b.type &&
	a.source === b.source &&
	a.ruleId === b.ruleId &&
	a.message === b.message &&
	sameParams(a.params, b.params);

export const sameIssues = (a: Issues, b: Issues): boolean =>
	a.length === b.length && a.every((known, index) => sameIssue(known, b[index]));
