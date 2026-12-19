/** Makes `write`, which puts back the values at `paths`, and gives the fields there back to whose they were. */
export type Restore = (paths: readonly string[], write: () => void) => void;

/** A module of its own, so what reads it does not bring the container with it. */
const holders = new WeakMap<object, () => Restore | undefined>();

/** Lets {@link holdOwnership} hold whose the fields of `container` are, where `hold` says it can. */
export function registerOwnership(container: object, hold: () => Restore | undefined): void {
	holders.set(container, hold);
}

/**
 * Remembers whose each field of `container` with a bound default is, and gives the function that puts values back as one
 * change, ownership with them.
 *
 * @remarks Value by value, a restored value that equals the default of that moment would be taken for no edit, and the answer to the next one would replace it.
 */
export const holdOwnership = (container: object): Restore => holders.get(container)?.() ?? ((_, write) => write());
