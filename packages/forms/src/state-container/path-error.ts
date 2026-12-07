/** Why the container refused a path: a segment it reserves, or a row its array does not have. */
export type FormPathRefusalReason = 'reserved-segment' | 'missing-row';

/**
 * Thrown by a command of the container for a path it cannot take.
 *
 * @remarks
 * A path segment that starts with `__`, or is `constructor`, `prototype` or `__proto__`, is reserved, and a path that
 * names a row its array does not have would leave a hole. Typed so a caller that writes paths it did not author, such
 * as the keys of a posted body, can tell a refused path from a failure and answer it as a validation result.
 */
export class FormPathError extends Error {
	override readonly name = 'FormPathError';
	readonly path: string;
	readonly reason: FormPathRefusalReason;

	constructor(path: string, reason: FormPathRefusalReason, message: string) {
		super(message);
		this.path = path;
		this.reason = reason;
	}
}
