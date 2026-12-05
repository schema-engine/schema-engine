import type { FormEngineRuntime } from '../engine/form-engine.js';
import {
	DEFAULT_NOT_CHECKED,
	issuePath,
	type SubmissionSchema,
	type SubmissionSchemaConfig,
} from '../engine/submission-schema.js';
import { getElementChildren, ELEMENT_CHILDREN_KEY } from '../lib/element-children.js';
import {
	collectDefaultValues,
	flattenStepElements,
	type DefaultConflict,
	type DefaultSource,
} from '../lib/field-scope.js';
import { logger } from '../lib/logger.js';
import { omitPaths } from '../lib/omit-paths.js';
import { clonePlainValue, getValueAtPath, setValueAtPath, templatePath } from '../lib/path-values.js';

/**
 * The `defaults` objects already reported for each config, `NO_DEFAULTS` standing in for none.
 *
 * @remarks
 * A renderer may compute the start values for its markup and then start its runtime from the same `defaults` (Forms
 * Radiant rendered in the browser does), and each warning is given for the first of those computations only.
 */
const reported = new WeakMap<object, WeakSet<object>>();
const NO_DEFAULTS = {};

/** Where the warnings of a computation go: the logger the first time, nowhere when they were given already. */
type Log = Pick<typeof logger, 'warn' | 'error'>;
const SILENT: Log = { warn: () => undefined, error: () => undefined };

function firstReport(config: object, defaults: object): boolean {
	let seen = reported.get(config);
	if (!seen) {
		seen = new WeakSet();
		reported.set(config, seen);
	}
	if (seen.has(defaults)) return false;
	seen.add(defaults);
	return true;
}

/** The config path of every element in `config`, the form `validateForm` names an issue's location in. */
function configPaths(config: SubmissionSchemaConfig): Map<object, string> {
	const paths = new Map<object, string>();
	const visit = (elements: readonly unknown[], base: string) =>
		elements.forEach((element, index) => {
			if (typeof element !== 'object' || element === null || paths.has(element)) return;
			const path = `${base}.${index}`;
			paths.set(element, path);
			visit(getElementChildren(element) ?? [], `${path}.${ELEMENT_CHILDREN_KEY}`);
		});
	config.steps.forEach((step, index) => visit(step.elements ?? [], `steps.${index}.elements`));
	return paths;
}

/** Warns of every pair of config defaults that reach one field, the one used named first, once for all the rows. */
function reportConflicts(config: SubmissionSchemaConfig, conflicts: readonly DefaultConflict[], log: Log): void {
	if (!conflicts.length) return;
	const paths = configPaths(config);
	const configKey = ({ element, key }: DefaultSource) => `${paths.get(element) ?? '(element)'}.${key}`;
	const listed = new Set(
		conflicts.map(
			({ name, kept, dropped }) => `'${templatePath(name)}': ${configKey(kept)} over ${configKey(dropped)}`,
		),
	);
	log.warn(
		`These fields have two config defaults, and the one closer to the field, or else the first in document order, is used: ${[...listed].join(', ')}.`,
	);
}

/** Where a checked default came from, as the warning names it: the application's `defaultValues`, or the config. */
type DefaultOrigin = 'defaultValues' | 'defaultValue or initialValues';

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
	origin: DefaultOrigin,
	log: Log,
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
		log.error(
			`The ${origin} of these fields could not be checked and are dropped: ${listed(unchecked).join(', ')}.`,
		);
	}
	if (mismatched.length) {
		log.warn(
			`The ${origin} of these fields do not match what the form declares and are dropped: ${listed(mismatched).join(', ')}.`,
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
 * an error names its path. Of two config defaults that reach one field, the one closer to it is used, or else the first
 * in document order, and a warning names the field and both config keys.
 *
 * @remarks
 * `createFormRuntime` starts its container from these values, and a renderer that renders a form before or without a
 * runtime (a server render) starts from them too, so its markup holds what the runtime will. `collectInitialValues`
 * is the same merge without the checks and the warnings. The same `defaults` object (or none) computed again for the
 * same config is not reported again.
 *
 * A dropped `defaults` entry falls back to the config's default, and a dropped config default to the `defaults` entry:
 * `defaults` were checked before the merge, so a field the merge breaks was broken by the config, and its entry is
 * still good (a list keeps the rows the application gave, without the child defaults merged into them). A config
 * default the application overrides is never used, so it is never reported, nor is its conflict with another when the
 * entry replaces the field's value rather than merging into it. A list without an entry starts with no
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
	const log = firstReport(config, defaults ?? NO_DEFAULTS) ? logger : SILENT;
	const given = omitPaths(source, mismatchedFields(schema, source, 'defaultValues', log));
	const { values: merged, conflicts } = collectDefaultValues(flattenStepElements(config.steps), given);
	reportConflicts(config, conflicts, log);
	const refused = mismatchedFields(schema, merged, 'defaultValue or initialValues', log);
	if (!refused.length) return merged;
	const values = omitPaths(merged, refused);
	for (const path of refused.map((keys) => keys.join('.'))) {
		const entry = getValueAtPath(given, path);
		if (entry !== undefined) setValueAtPath(values, path, clonePlainValue(entry));
	}
	return values;
}
