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

/** Where a checked default came from, as the warning names it: the application's `defaultValues`, or the config. */
type DefaultSource = 'defaultValues' | 'defaultValue or initialValues';

/**
 * The path of every field whose default is not the value it declares, each as the list of keys `omitPaths` takes; a
 * warning names them.
 *
 * @remarks
 * A default is a start the application or the config gave, not a submission: a mismatch is theirs, and a form that
 * cannot render until it is fixed would take the user's form down with it. The whole default of a field goes, never
 * part of it: a list is one field, and a leaf inside a group is its own. A default a value schema cannot check (it
 * throws, or is asynchronous) goes too, and an error names its field, because a default never keeps the form from
 * rendering. The field's own rules (a required one, say) then ask the user for the value.
 */
function mismatchedFields(
	schema: SubmissionSchema,
	defaults: Readonly<Record<string, unknown>>,
	source: DefaultSource,
): PropertyKey[][] {
	const { issues } = schema.partial['~standard'].validate(defaults);
	if (!issues) return [];
	const unchecked = issues.filter((issue) => issue.message.startsWith(DEFAULT_NOT_CHECKED));
	const mismatched = issues.filter((issue) => !unchecked.includes(issue));
	const listed = (found: typeof issues) =>
		Array.from(
			new Map(found.map((issue) => [issuePath(issue) || '(form)', issue.message])),
			([path, message]) => `'${path}': ${message}`,
		);
	if (unchecked.length) {
		logger.error(
			`The ${source} of these fields could not be checked and are dropped: ${listed(unchecked).join(', ')}.`,
		);
	}
	if (mismatched.length) {
		logger.warn(
			`The ${source} of these fields do not match what the form declares and are dropped: ${listed(mismatched).join(', ')}.`,
		);
	}
	return issues.map((issue) =>
		(issue.path ?? []).map((segment) => (typeof segment === 'object' ? segment.key : segment)),
	);
}

/**
 * The values a form starts with: `defaults` checked against a partial of `engine.submissionSchema(config)`, merged
 * over the config's own defaults (each field's `defaultValue` and the rows a list starts with), and the merge checked
 * again. A field whose default is not the value it declares, or cannot be checked, starts without it, and a warning or
 * an error names its path.
 *
 * @remarks
 * `createFormRuntime` starts its container from these values, and a renderer that renders a form before or without a
 * runtime (a server render) starts from them too, so its markup holds what the runtime will. `collectInitialValues`
 * is the same merge without the checks.
 *
 * A dropped `defaults` entry falls back to the config's default, and a dropped config default to the `defaults` entry:
 * `defaults` were checked before the merge, so a field the merge breaks was broken by the config, and its entry is
 * still good (a list keeps the rows the application gave, without the child defaults merged into them). A config
 * default the application overrides is never used, so it is never reported. A list without an entry starts with no
 * rows, not `minItems` of them, since the rows it would be padded with are made from the defaults that were refused.
 * A field's path is its dotted name, so the keys of a refused field join into the path the entry is read at.
 * `defaults` of `null` is no defaults, as `undefined` is: an element property that was never set holds `null`.
 */
export function collectStartValues(
	engine: Pick<FormEngineRuntime, 'submissionSchema'>,
	config: SubmissionSchemaConfig,
	defaults?: Readonly<Record<string, unknown>> | null,
): Record<string, unknown> {
	const schema = engine.submissionSchema(config);
	const source = defaults ?? {};
	const given = omitPaths(source, mismatchedFields(schema, source, 'defaultValues'));
	const merged = collectInitialValues(flattenStepElements(config.steps), given);
	const refused = mismatchedFields(schema, merged, 'defaultValue or initialValues');
	if (!refused.length) return merged;
	const values = omitPaths(merged, refused);
	for (const path of refused.map((keys) => keys.join('.'))) {
		const entry = getValueAtPath(given, path);
		if (entry !== undefined) setValueAtPath(values, path, clonePlainValue(entry));
	}
	return values;
}
