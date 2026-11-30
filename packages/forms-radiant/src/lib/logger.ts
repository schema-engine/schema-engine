const TAG = '[schema-engine/forms-radiant]';

/**
 * The package's diagnostics, each prefixed with the package tag.
 *
 * @remarks
 * Plain `console` calls with no level switch. A diagnostic never carries data the package passes through: a field
 * value, a submission, a saved draft, analytics event data or an action's returned data. Pass a caught value through
 * `loggableError`, never as it is.
 */
export const logger = {
	info: (message: string, ...details: unknown[]): void => console.info(TAG, message, ...details),
	warn: (message: string, ...details: unknown[]): void => console.warn(TAG, message, ...details),
	error: (message: string, ...details: unknown[]): void => console.error(TAG, message, ...details),
};

/**
 * The value to log for a caught value: the `Error` itself, or a fixed message for anything else.
 *
 * @remarks
 * A thrown value that is not an `Error` may hold anything the app put in it, so it is never logged.
 */
export function loggableError(value: unknown): Error | string {
	return value instanceof Error ? value : 'A non-Error value was thrown';
}
