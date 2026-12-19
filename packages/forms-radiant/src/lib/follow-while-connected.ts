import type { RadiantElement } from '@ecopages/radiant';

/**
 * Observes the source a context hands `host` for as long as the host is connected.
 *
 * @remarks
 * A host is disconnected and connected again whenever its nodes move, as when a hydrating array places the rows a
 * server rendered, and Radiant does not hand it a value again that is the same as the last. So the source is kept
 * across a disconnect, and observing it starts again on connect.
 *
 * @param observe - Starts observing a source and takes what it says now, and returns the function that stops it.
 * @returns Takes each source the context delivers.
 */
export function followWhileConnected<TSource>(
	host: Pick<RadiantElement, 'isConnected' | 'registerConnectedCallback' | 'registerCleanupCallback'>,
	observe: (source: TSource) => () => void,
): (source: TSource | undefined) => void {
	let source: TSource | undefined;
	let stop: (() => void) | undefined;
	const start = (): void => {
		if (source !== undefined && !stop && host.isConnected) stop = observe(source);
	};
	const end = (): void => {
		stop?.();
		stop = undefined;
	};
	host.registerConnectedCallback(start);
	host.registerCleanupCallback(end);
	return (next) => {
		if (next !== source) end();
		source = next;
		start();
	};
}
