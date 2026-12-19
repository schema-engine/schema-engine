import type { FormFetch } from '@schema-engine/forms';
import { BREEDS } from './derivations';

/** The origin the example's breeds server answers for, which the engine lists in `derivationOrigins`. */
export const BREEDS_ORIGIN = 'https://api.example.com';

/** What the fake server does with a request: answer it, fail with a status, or be unreachable. */
export type BreedsOutcome = 'ok' | 'server-error' | 'offline';

/** What a test or a demo changes about the fake server, read at each request. */
export interface BreedsServer {
	/** The engine's request function for this example: it reaches no network. */
	readonly fetch: FormFetch;
	/** Milliseconds a request takes before it is answered. */
	latency: number;
	outcome: BreedsOutcome;
	/** Every request received, in order, with whether it was given up before it was answered. */
	readonly requests: Array<{ animal: string; aborted: boolean }>;
}

/**
 * A server that answers with the breeds of the animal in the query after `latency` milliseconds, or fails as `outcome`
 * says, and gives up a request whose signal aborts.
 */
export function createBreedsServer(initial: Partial<Pick<BreedsServer, 'latency' | 'outcome'>> = {}): BreedsServer {
	const requests: BreedsServer['requests'] = [];
	const server: BreedsServer = {
		latency: 200,
		outcome: 'ok',
		...initial,
		requests,
		fetch: async (input, init) => {
			const animal = new URL(String(input)).searchParams.get('animal') ?? '';
			const request = { animal, aborted: false };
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
			return new Response(JSON.stringify(BREEDS[animal as keyof typeof BREEDS] ?? []));
		},
	};
	return server;
}

/** The server the example's engines use, and the one its tests script. */
export const breedsServer = createBreedsServer();
