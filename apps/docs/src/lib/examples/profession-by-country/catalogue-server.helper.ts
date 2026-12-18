import type { FormFetch } from '@schema-engine/forms';
import { LANGUAGES, PROFESSIONS } from './derivations';

/** The origin the example's catalogue server answers for, which the engine lists in `derivationOrigins`. */
export const CATALOGUE_ORIGIN = 'https://api.example.com';

/** What the fake server does with a request: answer it, fail with a status, or be unreachable. */
export type CatalogueOutcome = 'ok' | 'server-error' | 'offline';

/** What a test or a demo changes about the fake server, read at each request. */
export interface CatalogueServer {
	/** The engine's request function for this example: it reaches no network. */
	readonly fetch: FormFetch;
	/** Milliseconds a request takes before it is answered. */
	latency: number;
	outcome: CatalogueOutcome;
	/** Every request received, in order, with whether it was given up before it was answered. */
	readonly requests: Array<{
		list: 'professions' | 'languages';
		country: string;
		edition?: string;
		aborted: boolean;
	}>;
}

/** What the server answers for a request: the professions of a country in an edition, or the languages of a country. */
function answer(url: URL) {
	const country = (url.searchParams.get('country') ?? '') as 'nl' | 'de';
	if (url.pathname.endsWith('/professions')) {
		const edition = (url.searchParams.get('edition') ?? '') as '2025' | '2026';
		return PROFESSIONS[edition]?.[country] ?? [];
	}
	return LANGUAGES[country] ?? [];
}

/**
 * A server that answers the lists after `latency` milliseconds, or fails as `outcome` says, and gives up a
 * request whose signal aborts.
 */
export function createCatalogueServer(
	initial: Partial<Pick<CatalogueServer, 'latency' | 'outcome'>> = {},
): CatalogueServer {
	const requests: CatalogueServer['requests'] = [];
	const server: CatalogueServer = {
		latency: 200,
		outcome: 'ok',
		...initial,
		requests,
		fetch: async (input, init) => {
			const url = new URL(String(input));
			const request = {
				list: url.pathname.endsWith('/professions') ? ('professions' as const) : ('languages' as const),
				country: url.searchParams.get('country') ?? '',
				edition: url.searchParams.get('edition') ?? undefined,
				aborted: false,
			};
			requests.push(request);
			await new Promise<void>((resolve, reject) => {
				const signal = init?.signal;
				const timer = setTimeout(resolve, server.latency);
				signal?.addEventListener(
					'abort',
					() => {
						clearTimeout(timer);
						request.aborted = true;
						reject(signal.reason);
					},
					{ once: true },
				);
			});
			if (server.outcome === 'offline') throw new TypeError('Failed to fetch');
			if (server.outcome === 'server-error') return new Response('', { status: 500 });
			return new Response(JSON.stringify(answer(url)));
		},
	};
	return server;
}

/** The server the example's engines use, and the one its tests script. */
export const catalogueServer = createCatalogueServer();
