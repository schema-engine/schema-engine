import type { FormEngineRuntime } from '../engine/form-engine.js';
import {
	DEFAULT_NOT_CHECKED,
	issuePath,
	type SubmissionSchema,
	type SubmissionSchemaConfig,
} from '../engine/submission-schema.js';
import { collectInitialValues, flattenStepElements } from '../lib/field-scope.js';
import { logger } from '../lib/logger.js';
import { omitPaths } from '../lib/omit-paths.js';
import { clonePlainValue, getValueAtPath, setValueAtPath } from '../lib/path-values.js';

/**
 * The `defaults` objects already checked against each config.
 *
 * @remarks
 * A renderer may compute the start values for its markup and then start its runtime from the same `defaults` (Forms
 * Radiant rendered in the browser does), and a refused entry is reported for the first of those checks only.
 */
const reported = new WeakMap<object, WeakSet<object>>();

/** What a checked value is, as the warning names it: the application's `defaultValues`, or the merge. */
type Checked = 'defaultValues' | 'start values';

/**
 * The path of every field whose value in `values` is not the value it declares, each as the list of keys `omitPaths`
 * takes; a warning names them unless `quiet`.
 *
 * @remarks
 * A default is a start the application gave, not a submission: a mismatch is the application's, and a form that
 * cannot render until it is fixed would take the user's form down with it. The whole value of a field goes, never part
 * of it: a list is one field, and a leaf inside a group is its own. A value a value schema cannot check (it throws, or
 * is asynchronous) goes too, and an error names its field, because a default never keeps the form from rendering. The
 * field's own rules (a required one, say) then ask the user for the value.
 */
function mismatchedFields(
	schema: SubmissionSchema,
	values: Readonly<Record<string, unknown>>,
	checked: Checked,
	quiet: boolean,
): PropertyKey[][] {
	const { issues } = schema.partial['~standard'].validate(values);
	if (!issues) return [];
	const unchecked = issues.filter((issue) => issue.message.startsWith(DEFAULT_NOT_CHECKED));
	const mismatched = issues.filter((issue) => !unchecked.includes(issue));
	const listed = (found: typeof issues) =>
		Array.from(
			new Map(found.map((issue) => [issuePath(issue) || '(form)', issue.message])),
			([path, message]) => `'${path}': ${message}`,
		);
	if (unchecked.length && !quiet) {
		logger.error(
			`The ${checked} of these fields could not be checked and are dropped: ${listed(unchecked).join(', ')}.`,
		);
	}
	if (mismatched.length && !quiet) {
		logger.warn(
			`The ${checked} of these fields do not match what the form declares and are dropped: ${listed(mismatched).join(', ')}.`,
		);
	}
	return issues.map((issue) =>
		(issue.path ?? []).map((segment) => (typeof segment === 'object' ? segment.key : segment)),
	);
}

/**
 * The values a form starts with: `defaults` checked against a partial of `engine.submissionSchema(config)`, merged
 * over the config's own defaults (each field's `defaultValue` and the rows a list starts with), and the merge checked
 * again. A `defaults` entry that is not the value its field declares, or cannot be checked, is dropped, a warning or an
 * error names its path, and the field starts from the config's default.
 *
 * @remarks
 * `createFormRuntime` starts its container from these values, and a renderer that renders a form before or without a
 * runtime (a server render) starts from them too, so its markup holds what the runtime will. `collectInitialValues`
 * is the same merge without the checks. The same `defaults` object checked again against the same config is not
 * reported again. `defaults` of `null` is no defaults, as `undefined` is: an element property that was never set
 * holds `null`.
 *
 * `engine.validateForm` refuses a config default its field does not declare, but the merge can still make a value no
 * piece of it was: it merges into a record, so a `defaults` record blends with a record-valued `defaultValue` (a union
 * of objects ends up with keys of both), and a config's names can place two defaults at one field (a group's
 * `defaultValue` and a dotted child name, or one name in two steps). The second check catches what the merge made: such
 * a field starts from its `defaults` entry whole when there is one (it passed alone), and without a value otherwise. A
 * list without an entry then starts with no rows, not `minItems` of them. A field's path is its dotted name, so the
 * keys of a refused field join into the path the entry is read at. A config that did not go through `validateForm`
 * has its defaults checked by this second check only.
 */
export function collectStartValues(
	engine: Pick<FormEngineRuntime, 'submissionSchema'>,
	config: SubmissionSchemaConfig,
	defaults?: Readonly<Record<string, unknown>> | null,
): Record<string, unknown> {
	const source = defaults ?? {};
	let checked = reported.get(config);
	if (!checked) {
		checked = new WeakSet<object>();
		reported.set(config, checked);
	}
	const quiet = checked.has(source);
	checked.add(source);
	const schema = engine.submissionSchema(config);
	const given = omitPaths(source, mismatchedFields(schema, source, 'defaultValues', quiet));
	const merged = collectInitialValues(flattenStepElements(config.steps), given);
	const refused = mismatchedFields(schema, merged, 'start values', quiet);
	if (!refused.length) return merged;
	const values = omitPaths(merged, refused);
	for (const path of refused.map((keys) => keys.join('.'))) {
		const entry = getValueAtPath(given, path);
		if (entry !== undefined) setValueAtPath(values, path, clonePlainValue(entry));
	}
	return values;
}
