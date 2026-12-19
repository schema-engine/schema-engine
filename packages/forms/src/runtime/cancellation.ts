/** A submission or a step change a runtime has in progress. */
export interface RunningOperation {
	/** Gives it up, so it ends `cancelled` with no further wait, unless its actions and `onSubmit` have started. */
	readonly cancel: () => void;
}

/** A module of its own, so what reads it does not bring the runtime with it. */
const runtimes = new WeakMap<object, () => RunningOperation | undefined>();

/**
 * Lets {@link runningOperation} read what the runtime of `container` has in progress.
 *
 * @remarks Held by the container, which is the same object in a runtime that an application has wrapped.
 */
export function registerOperations(container: object, running: () => RunningOperation | undefined): void {
	runtimes.set(container, running);
}

/**
 * What the runtime of `container` has in progress.
 *
 * @remarks Read before and after a call that may start one, it tells whether the call did, so a caller gives up only what it started.
 */
export const runningOperation = (container: object): RunningOperation | undefined => runtimes.get(container)?.();
