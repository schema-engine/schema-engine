import { loggableError, logger } from './logger.js';

/**
 * Calls every listener with `value`, and logs `failure` with what one of them throws.
 *
 * @remarks A listener is the application's: one that throws keeps neither the others from being called nor the command that tells them from ending.
 */
export function tellListeners<T>(listeners: Iterable<(value: T) => void>, value: T, failure: string): void {
	for (const listener of listeners) {
		try {
			listener(value);
		} catch (error) {
			logger.error(failure, loggableError(error));
		}
	}
}
