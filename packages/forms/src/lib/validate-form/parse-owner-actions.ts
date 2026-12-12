import { parseActions, type ParsedActionSequence } from '@schema-engine/actions';
import type { Identity } from '@schema-engine/registry';
import { FormActionTriggerOptions } from '../../actions/triggers.js';
import type { FormValidationIssue, Path } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import { fromSchemaIssues } from './schema-issues.js';

/**
 * Parses the `actions` of the form or of a step with {@link parseActions}, at `actions` under the owner.
 *
 * @param scope - For a step, the ids of the actions a trigger dispatches beside it: the form's `actions`, plus every
 * earlier step's on a single-step recipe, where all steps run together. A wizard runs one step at a time, so there a step
 * is checked against the form's ids only.
 *
 * @remarks
 * A nested array is a group of actions that run together; its members sit one level deeper in the path. The items
 * arrive as authored: `parseActions` reports an entry that is not an object or has no registered `$type` as that
 * entry's issue.
 */
export function parseOwnerActions(
	items: readonly unknown[] | undefined,
	options: Pick<ValidateFormOptions, 'actions'>,
	ownerPath: Path,
	scope?: readonly Identity[],
): { issues: FormValidationIssue[]; items?: ParsedActionSequence } {
	if (!items) return { issues: [] };
	const result = parseActions(options.actions, items, {
		triggers: FormActionTriggerOptions,
		path: [...ownerPath, 'actions'],
		scope,
	});
	if (!result.success) return { issues: fromSchemaIssues(result.issues, []) };
	return { issues: [], items: result.data };
}
