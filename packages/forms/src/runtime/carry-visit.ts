import type { SubmissionSchemaConfig } from '../engine/submission-schema.js';
import { getValueAtPath } from '../lib/path-values.js';
import { buildSubmissionShape, holdsSameField, type SubmissionShape } from '../lib/submission-shape.js';
import type { FieldVisit } from '../state-container/field-visits.js';
import { changedPaths } from '../state-container/value-tree.js';

type Values = Readonly<Record<string, unknown>>;

/** The shape below `shape` at one segment of a path: a row of a list, or a field of an object. */
function shapeAt(shape: SubmissionShape | undefined, segment: string): SubmissionShape | undefined {
	if (shape?.kind === 'array') return shape.row;
	return shape?.kind === 'object' && Object.hasOwn(shape.fields, segment) ? shape.fields[segment] : undefined;
}

/**
 * The visit a form starts in when its config changes while the user is in a field: the one the form it replaces had
 * open, when the new config still has that field.
 *
 * @remarks
 * Focus does not leave a field that stays, so its visit goes on: leaving it validates and commits as if the config had
 * not changed. The field survives by the rule {@link carryValues} keeps a value by, a field at the same path with the same
 * `$type`, and its row must be one the new form has. The visit is still compared with the value on arrival, unless the new config gave the
 * field another value, which is a write of the form's and no commit of the user's.
 *
 * @param values - The values the new form starts with.
 */
export function carryVisit(
	visit: FieldVisit,
	previous: { readonly config: SubmissionSchemaConfig; readonly values: Values },
	next: { readonly config: SubmissionSchemaConfig; readonly values: Values },
): FieldVisit | undefined {
	let before: SubmissionShape | undefined = buildSubmissionShape(previous.config.steps);
	let after: SubmissionShape | undefined = buildSubmissionShape(next.config.steps);
	const segments = visit.path.split('.');
	for (const [depth, segment] of segments.entries()) {
		if (after?.kind === 'array') {
			const rows = getValueAtPath(next.values, segments.slice(0, depth).join('.'));
			if (!Array.isArray(rows) || Number(segment) >= rows.length) return undefined;
		}
		before = shapeAt(before, segment);
		after = shapeAt(after, segment);
		if (!before || !after || !holdsSameField(before, after)) return undefined;
	}
	const value = getValueAtPath(next.values, visit.path);
	const kept = changedPaths(getValueAtPath(previous.values, visit.path), value).length === 0;
	return kept ? visit : { ...visit, at: value };
}
