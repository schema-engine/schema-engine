/**
 * The paths of the fields writes from outside the form have taken over, by container, for those that keep bound defaults.
 *
 * @remarks A module of its own, so the entries that read it do not bring the container with them.
 */
const owners = new WeakMap<object, () => Set<string> | undefined>();

/** Lets the readers of this module see what `container` holds, which `read` gives. */
export function registerOwnership(container: object, read: () => Set<string> | undefined): void {
	owners.set(container, read);
}

/** The paths of the fields taken over in `container`, or `undefined` where it keeps no bound default. */
export const ownedFields = (container: object): ReadonlySet<string> | undefined => owners.get(container)?.();

/** Remembers which fields of `container` are taken over, and gives the function that makes it so again. */
export function holdOwnership(container: object): () => void {
	const owned = owners.get(container)?.();
	const held = [...(owned ?? [])];
	return () => {
		owned?.clear();
		for (const path of held) owned?.add(path);
	};
}
