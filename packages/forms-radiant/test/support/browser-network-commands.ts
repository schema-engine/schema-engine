import type { BrowserCommand } from 'vitest/node';

declare module 'vitest/browser' {
	interface BrowserCommands {
		/** Breaks the connection of the first request whose URL matches `pattern`, and lets every later one through. */
		failFirstRequest: (pattern: string) => Promise<void>;
		/** How many requests whose URL matches `pattern` the page has made since `failFirstRequest` was called. */
		requestsMade: (pattern: string) => Promise<number>;
		/** Removes the route `failFirstRequest` put on `pattern`, so the worker's pages are served as usual again. */
		stopFailingRequests: (pattern: string) => Promise<void>;
	}
}

/** What `failFirstRequest` set up for a pattern: the requests it has seen, and how to take the route away. */
interface Interception {
	count: number;
	readonly stop: () => Promise<void>;
}

/** The interceptions of each browser context, by pattern. */
const interceptions = new WeakMap<object, Map<string, Interception>>();

const failFirstRequest: BrowserCommand<[pattern: string]> = async ({ context }, pattern) => {
	const known = interceptions.get(context) ?? new Map<string, Interception>();
	interceptions.set(context, known);
	const handler: Parameters<typeof context.route>[1] = async (route) => {
		const interception = known.get(pattern);
		if (interception) interception.count += 1;
		if (interception?.count === 1) await route.abort('connectionreset');
		else await route.continue();
	};
	await context.route(pattern, handler);
	known.set(pattern, { count: 0, stop: () => context.unroute(pattern, handler) });
};

const requestsMade: BrowserCommand<[pattern: string]> = ({ context }, pattern) =>
	interceptions.get(context)?.get(pattern)?.count ?? 0;

const stopFailingRequests: BrowserCommand<[pattern: string]> = async ({ context }, pattern) => {
	const known = interceptions.get(context);
	await known?.get(pattern)?.stop();
	known?.delete(pattern);
};

/**
 * Browser commands that fail real requests of the page, so a test can hold a chunk of the app out of reach for one
 * request and bring it back, which no stand-in importer can: the page's own `import()` goes to the network. The route
 * lives for the browser context, which every test file of a worker shares, and a route disables the browser's HTTP
 * cache, so a test removes it when it is done.
 */
export const browserNetworkCommands = { failFirstRequest, requestsMade, stopFailingRequests };
