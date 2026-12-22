import { isPathExcluded, type ValidationIssue } from '../engine/value-validation.js';
import type { Finding, NativeFact } from './container-state.js';
import { issue, NO_ISSUES, sameIssues, type Issues } from './issues.js';
import { entries, type Tree } from './state-tree.js';
import type { FormStateIssue, NativeValidity } from './types.js';
import { createMap, type NullMap } from './value-tree.js';

/** What a check found for one path. */
export interface PathFindings {
	readonly errors: FormStateIssue[];
	readonly warnings: FormStateIssue[];
}

const ruleIssue = (found: ValidationIssue): FormStateIssue =>
	issue(found.type, 'validation', { ruleId: found.ruleId, params: found.params, message: found.message });

const nativeIssue = (validity: NativeValidity): FormStateIssue =>
	issue(validity.type, 'native', { params: validity.params, message: validity.message });

/** What a check found for each path: what its rules raised, then the native fact of each path it covered. */
export function findingsOf(
	raisedByPath: Readonly<Record<string, readonly ValidationIssue[]>>,
	scope: { readonly native: Tree<NativeFact>; readonly excluded: readonly string[] },
	inScope: (path: string) => boolean,
): NullMap<PathFindings> {
	const found = createMap<PathFindings>();
	const at = (path: string): PathFindings => (found[path] ??= { errors: [], warnings: [] });
	for (const [path, issues] of Object.entries(raisedByPath)) {
		for (const raised of issues) {
			at(path)[raised.severity === 'warning' ? 'warnings' : 'errors'].push(ruleIssue(raised));
		}
	}
	for (const [path, fact] of entries(scope.native)) {
		if (inScope(path) && !isPathExcluded(scope.excluded, path)) at(path).errors.push(nativeIssue(fact.validity));
	}
	return found;
}

/** What to record for a path: `previous` when `found` reports the same, `undefined` when it reports nothing. */
export function reuseFinding(previous: Finding | undefined, found: PathFindings | undefined): Finding | undefined {
	const errors: Issues = found?.errors ?? NO_ISSUES;
	const warnings: Issues = found?.warnings ?? NO_ISSUES;
	if (errors.length === 0 && warnings.length === 0) return undefined;
	if (previous && sameIssues(previous.errors, errors) && sameIssues(previous.warnings, warnings)) return previous;
	return Object.freeze({
		errors: errors.length === 0 ? NO_ISSUES : Object.freeze([...errors]),
		warnings: warnings.length === 0 ? NO_ISSUES : Object.freeze([...warnings]),
	});
}
