import type { BrowserCommand } from 'vitest/node';

declare module 'vitest/browser' {
	interface BrowserCommands {
		/** Breaks the connection of the first request whose URL matches `pattern`, and lets every later one through. */
		failFirstRequest: (pattern: string) => Promise<void>;
		/** How many requests whose URL matches `pattern` the page has made since `failFirstRequest` was called. */
		requestsMade: (pattern: string) => Promise<number>;
	}
}

/** The requests each pattern has seen, by the context of the page that asked for them. */
const seen = new WeakMap<object, Map<string, number>>();

const failFirstRequest: BrowserCommand<[pattern: string]> = async ({ context }, pattern) => {
	const counts = seen.get(context) ?? new Map<string, number>();
	seen.set(context, counts);
	counts.set(pattern, 0);
	await context.route(pattern, async (route) => {
		const count = (counts.get(pattern) ?? 0) + 1;
		counts.set(pattern, count);
		if (count === 1) await route.abort('connectionreset');
		else await route.continue();
	});
};

const requestsMade: BrowserCommand<[pattern: string]> = ({ context }, pattern) => seen.get(context)?.get(pattern) ?? 0;

/**
 * Browser commands that fail real requests of the page, so a test can hold a chunk of the app out of reach for one
 * request and bring it back, which no stand-in importer can: the page's own `import()` goes to the network.
 */
export const browserNetworkCommands = { failFirstRequest, requestsMade };
