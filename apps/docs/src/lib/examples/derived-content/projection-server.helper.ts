import type { FormFetch } from '@schema-engine/forms';

/** The origin the example's projection server answers for, which the engine lists in `derivationOrigins`. */
export const PROJECTION_ORIGIN = 'https://api.example.com';

/** What the fake server does with a request: answer it, fail with a status, or be unreachable. */
export type ProjectionOutcome = 'ok' | 'server-error' | 'not-found' | 'offline';

/** What a test or a demo changes about the fake server, read at each request. */
export interface ProjectionServer {
	/** The engine's request function for this example: it reaches no network. */
	readonly fetch: FormFetch;
	/** Milliseconds a request takes before it is answered. */
	latency: number;
	outcome: ProjectionOutcome;
	/** Every request received, in order, with whether it was given up before it was answered. */
	readonly requests: Array<{ url: string; body: { age: number; salary: number }; aborted: boolean }>;
}

/**
 * What the server answers: the monthly pension, and the capital at five points between the age and 65.
 *
 * @remarks The pension is the salary over the years left to 65, spread over 480 months, and the capital grows by a tenth
 * of the salary each year, so each answer follows its inputs.
 */
export function projectionAnswer({ age, salary }: { age: number; salary: number }) {
	const left = Math.max(0, 65 - age);
	return {
		monthlyPension: Math.round((salary * left) / 480),
		series: [1, 2, 3, 4, 5].map((step) => {
			const years = Math.round((left * step) / 5);
			return { year: age + years, capital: Math.round(salary * 0.1 * years) };
		}),
	};
}

/**
 * A server that works out a monthly pension from an age and a salary after `latency` milliseconds, or fails as
 * `outcome` says, and gives up a request whose signal aborts.
 */
export function createProjectionServer(
	initial: Partial<Pick<ProjectionServer, 'latency' | 'outcome'>> = {},
): ProjectionServer {
	const requests: ProjectionServer['requests'] = [];
	const server: ProjectionServer = {
		latency: 200,
		outcome: 'ok',
		...initial,
		requests,
		fetch: async (input, init) => {
			const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
				age: number;
				salary: number;
			};
			const request = { url: String(input), body, aborted: false };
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
			if (server.outcome === 'not-found') return new Response('', { status: 404 });
			return new Response(JSON.stringify(projectionAnswer(body)));
		},
	};
	return server;
}

/** The server the example's engines use, and the one its tests script. */
export const projectionServer = createProjectionServer();
