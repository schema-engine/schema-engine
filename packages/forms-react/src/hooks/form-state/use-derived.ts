import { useSyncExternalStore } from 'react';
import type { DerivedResult } from '@schema-engine/forms';
import { useFormStateContext } from './context.js';

/**
 * The result of the derivation `id`, which re-renders the component when the result changes.
 *
 * @remarks
 * `undefined` while the form lists no such derivation, or its engine registers none. A derivation that runs over time is
 * `pending` until its answer arrives and the component renders again then: the runtime's `getDerived` answers the same
 * object until the result changes, which is what makes it a store snapshot, and notifies its subscribers when an answer
 * settles. Not for a prop an element binds, which the renderer already resolves.
 */
export function useDerived(id: string): DerivedResult | undefined {
	const { runtime } = useFormStateContext();
	const read = () => runtime.getDerived(id);
	const readServer = () => (runtime.getServerDerived ?? runtime.getDerived)(id);
	return useSyncExternalStore(runtime.subscribe, read, readServer);
}
