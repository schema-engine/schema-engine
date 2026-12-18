import { logger } from '../logger.js';

/**
 * The warnings already logged, per owner.
 *
 * @remarks A renderer re-validates an inline raw config on every render, so a warning would otherwise repeat.
 */
const warned = new WeakMap<object, Set<string>>();

/** Logs `message` for the form `formId` once per owner. */
export function warnOnce(owner: object, formId: string, message: string): void {
	const seen = warned.get(owner) ?? new Set<string>();
	warned.set(owner, seen);
	const key = `${formId}\n${message}`;
	if (seen.has(key)) return;
	seen.add(key);
	logger.warn(`Form '${formId}': ${message}`);
}
