import { resolveFieldRef } from '../lib/field-ref.js';
import { frozenCopy } from '../lib/frozen-copy.js';
import type { DependencyIndex } from '../schemas/validation/dependencies.js';
import { arrayIn, readAt, type Dependency, type ServerEntry, type State } from './container-state.js';
import { issue, sameIssues, type Issues } from './issues.js';
import { anchorOf, resolveAnchor } from './row-ids.js';
import { assertFieldPath, assertRowsExist, internalPath } from './row-paths.js';
import { selfAt, setSelfEach, stable, type Tree } from './state-tree.js';
import { submittedTree, toFormPath, type SubmissionRecord } from './submission.js';
import { FORM_ROOT, type FormStateErrorInput, type FormStateErrorsInput, type FormStateIssue } from './types.js';
import type { NullMap } from './value-tree.js';

/** The previous issues when `next` says the same, so an unchanged path keeps its objects. */
const reuseIssues = (previous: Issues | undefined, next: Issues): Issues =>
	previous && sameIssues(previous, next) ? previous : Object.freeze([...next]);

/** What a path's rules read, as the values they have now. */
function dependenciesOf(path: string, values: NullMap, index: DependencyIndex): readonly Dependency[] {
	return index
		.referencesOf(path)
		.map((reference) => ({ reference, value: readAt(values, resolveFieldRef(reference, path)) }));
}

/** The issues a host gave for one path, as the container keeps them. */
function serverIssues(input: FormStateErrorInput | readonly FormStateErrorInput[]): Issues {
	return (Array.isArray(input) ? (input as readonly FormStateErrorInput[]) : [input as FormStateErrorInput]).map(
		(given) =>
			issue(given.type ?? 'server', 'server', {
				params: given.params === undefined ? undefined : frozenCopy(given.params),
				message: given.message,
			}),
	);
}

/**
 * The issues of a server's answer to the submission `record`, by the path they had in it.
 *
 * @param declaredPaths - The paths the form's fields have for given values; an error of any other path is a form error.
 *
 * @remarks Every path is checked here, so a bad one throws whether or not the answer is then applied.
 */
export function readServerErrors(
	record: SubmissionRecord,
	errors: FormStateErrorsInput,
	declaredPaths: (values: NullMap) => ReadonlySet<string>,
): ReadonlyArray<readonly [string, Issues]> {
	const submitted = submittedTree(record);
	const declared = declaredPaths(submitted);
	const given: Array<readonly [string, Issues]> = [];
	const undeclared: FormStateIssue[] = [];
	for (const [path, input] of Object.entries(errors)) {
		if (path !== FORM_ROOT) assertFieldPath(path, 'setServerErrors');
		assertRowsExist('setServerErrors', path, submitted);
		const issues = serverIssues(input);
		if (path === FORM_ROOT) given.push([path, issues]);
		else if (declared.has(path)) given.push([toFormPath(record, path), issues]);
		else undeclared.push(...issues);
	}
	const root = given.findIndex(([path]) => path === FORM_ROOT);
	if (undeclared.length > 0) {
		if (root < 0) given.push([FORM_ROOT, undeclared]);
		else given[root] = [FORM_ROOT, [...given[root][1], ...undeclared]];
	}
	return given;
}

/** Whether the target of a server error, and the values its path's rules read, are as they were when the submission began. */
function targetUnchanged(
	record: SubmissionRecord,
	state: State,
	was: string,
	now: string,
	index: DependencyIndex,
): boolean {
	if (was === '') return Object.is(record.values, state.values);
	if (!Object.is(readAt(record.values, was), readAt(state.values, now))) return false;
	return index
		.referencesOf(now)
		.every((reference) =>
			Object.is(
				readAt(record.values, resolveFieldRef(reference, was)),
				readAt(state.values, resolveFieldRef(reference, now)),
			),
		);
}

/**
 * The server errors of `state` once the answer `given` is in: each error at the place its field has now, unless the
 * field, or a value its rules read, changed since the submission.
 */
export function serverTree(
	record: SubmissionRecord,
	given: ReadonlyArray<readonly [string, Issues]>,
	state: State,
	index: DependencyIndex,
): Tree<ServerEntry> {
	const known = state.server;
	const applied: Array<[string, ServerEntry]> = [];
	for (const [path, issues] of given) {
		if (issues.length === 0) continue;
		const was = internalPath(path);
		const where = resolveAnchor(anchorOf(record.ids, was), state.ids);
		if (where === undefined || !targetUnchanged(record, state, was, where, index)) continue;
		const dependencies = where === '' ? [] : dependenciesOf(where, state.values, index);
		const previous = selfAt(known, where);
		const kept = reuseIssues(previous?.issues, issues);
		applied.push([
			where,
			previous &&
			previous.issues === kept &&
			previous.dependencies.length === dependencies.length &&
			previous.dependencies.every(
				(one, position) =>
					one.reference === dependencies[position].reference &&
					Object.is(one.value, dependencies[position].value),
			)
				? previous
				: { issues: kept, dependencies },
		]);
	}
	return stable(known, setSelfEach(undefined, applied, arrayIn(state.values)));
}
