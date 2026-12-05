/** The prefix that anchors a field reference at the form root. */
export const ROOT_ANCHOR = '$.';

/**
 * Resolves a field reference written on `fieldPath` to an absolute value path.
 *
 * @remarks
 * A bare name is a sibling: `accountType` written on `contacts.0.email` resolves
 * to `contacts.0.accountType`, and on `address.street` to `address.accountType`.
 * A reference that already contains a dot is absolute from the form root, so
 * `billing.country` means the same field wherever it is written. A reference
 * that starts with `$.` is anchored at the root: `$.country` is the top-level
 * `country` from anywhere, which a bare name inside a group or a row cannot say.
 * `$` is the JSONPath root; no field can be named `$` (it is a reserved path
 * segment), so the anchor is never a field.
 *
 * Constraints and cross-field validation ask the same question of an authored
 * name, so they share one answer here; two implementations drifted once already.
 */
export function resolveFieldRef(fieldRef: string, fieldPath?: string): string {
	if (fieldRef.startsWith(ROOT_ANCHOR)) return fieldRef.slice(ROOT_ANCHOR.length);
	if (!fieldPath || fieldRef.includes('.')) {
		return fieldRef;
	}

	const parts = fieldPath.split('.');
	const last = parts[parts.length - 1];
	if (!Number.isNaN(Number(last))) {
		return `${fieldPath}.${fieldRef}`;
	}

	parts.pop();
	const parentPath = parts.join('.');
	return parentPath ? `${parentPath}.${fieldRef}` : fieldRef;
}
