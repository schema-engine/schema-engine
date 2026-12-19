/** A module of its own, so what reads it does not bring the runtime with it. */
const cancellers = new WeakMap<object, () => void>();

/**
 * Lets {@link cancelOperation} end what the runtime of `container` has in progress.
 *
 * @remarks Held by the container, which is the same object in a runtime that an application has wrapped.
 */
export function registerCanceller(container: object, cancel: () => void): void {
	cancellers.set(container, cancel);
}

/**
 * Gives up the submission or the step change in progress over `container`, which ends `cancelled` with no wait.
 *
 * @remarks A submission whose actions and `onSubmit` have started is left to run to its end.
 */
export const cancelOperation = (container: object): void => cancellers.get(container)?.();
