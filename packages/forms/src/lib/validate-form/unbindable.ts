import type { FormConfigIssueParams, FormValidationIssue } from './issues.js';

/** Why a key of an element cannot be bound to a derivation: see `forms/unbindable-key`. */
export type UnbindableReason = FormConfigIssueParams['forms/unbindable-key']['reason'];

/** The `forms/unbindable-key` issue of a document that binds `key` of an element of `type`, at the key. */
export function unbindableIssue(type: string, key: string, reason: UnbindableReason): FormValidationIssue {
	const why = {
		missing: `the schema of \`${type}\` has no key \`${key}\``,
		required: `the schema of \`${type}\` requires \`${key}\``,
		static: `\`${type}\` holds no value`,
		container: `\`${type}\` holds other fields, not a value of its own`,
		row: `it is inside the rows of a list, and one reference cannot answer for each row`,
	}[reason];
	return {
		path: [key],
		message: `A form cannot bind '${key}' to a derivation: ${why}.`,
		code: 'forms/unbindable-key',
		params: { type, key, reason },
	};
}
