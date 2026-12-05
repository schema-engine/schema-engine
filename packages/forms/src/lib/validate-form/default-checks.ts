import { DEFAULT_NOT_CHECKED, issuePath, type SubmissionSchema } from '../../engine/submission-schema.js';
import { containerKindOf } from '../container-kind-of.js';
import { isPlainObject } from '../is-plain-object.js';
import { issueAt, type FormValidationIssue } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import { brandElementTree, type RetainedElement } from './parse-elements.js';

/** The key an element is checked under, whatever its name: a scalar row's child may have none. */
const KEY = 'default';

/**
 * Why `schema`, the submission schema of a form holding only one field, refuses `value` as that field's default, or
 * `undefined` when its `partial` accepts it.
 *
 * @remarks
 * A message names the key inside the default it is about (`city` of a group's default), and none for the default as a
 * whole or a row of a list.
 */
function refusal(schema: SubmissionSchema, value: unknown): string | undefined {
	const { issues } = schema.partial['~standard'].validate({ [KEY]: value });
	if (!issues) return undefined;
	const messages = issues.map((issue) => {
		if (issue.message.startsWith(DEFAULT_NOT_CHECKED)) return issue.message;
		const inside = issuePath(issue).slice(KEY.length + 1);
		return `The default does not match what this field declares${inside ? ` at '${inside}'` : ''}: ${issue.message}`;
	});
	return [...new Set(messages)].join('; ');
}

/**
 * The config defaults that the value declarations of their fields refuse: an element's `defaultValue`, and the
 * `initialValues` an array container merges into every row it adds.
 *
 * @remarks
 * These defaults depend only on the config, so a refused one is an authoring error, reported at its config key. Each
 * default is checked alone against its own element by the submission schema's `partial`, so an empty value passes and
 * a value schema that cannot check it (it throws, or is asynchronous) is an issue too. A list row added later is
 * merged key by key from these defaults, so once each passes, the row does as well.
 */
export function defaultIssues(
	retained: readonly RetainedElement[],
	options: ValidateFormOptions,
): FormValidationIssue[] {
	return retained.flatMap(({ config, path, children }) => {
		const defaults: Array<[string, unknown]> = [];
		if (config.defaultValue !== undefined) defaults.push(['defaultValue', config.defaultValue]);
		const kind = containerKindOf(options.elements.get(config.$type));
		if (kind === 'array' && isPlainObject(config.initialValues)) {
			defaults.push(['initialValues', [config.initialValues]]);
		}
		const own: FormValidationIssue[] = [];
		if (defaults.length) {
			const element = brandElementTree({ ...config, name: KEY }, options.elements);
			const schema = options.submissionSchema({ steps: [{ elements: [element] }] });
			for (const [key, value] of defaults) {
				const message = refusal(schema, value);
				if (message !== undefined) own.push(issueAt([...path, key], message));
			}
		}
		return [...own, ...defaultIssues(children, options)];
	});
}
