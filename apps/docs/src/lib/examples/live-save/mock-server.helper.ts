import type { FormFetch } from '@schema-engine/forms';

/** What the mock server knows about a request when it decides how long to take. */
export interface MockRequest {
	method: string;
	/** The path, such as `/api/profile`; a draft's key is part of it. */
	path: string;
	/** How many requests the server has answered for this method and route, this one included. */
	count: number;
}

/** The part of Web Storage the mock server keeps its documents in, so a reload finds a saved draft. */
export type MockStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface MockServerOptions {
	/** How long a request takes, in milliseconds. The default is {@link visibleDelay}. */
	delay?: (request: MockRequest) => number;
	/** Where documents are kept: `localStorage` by default. */
	store?: MockStore;
}

/**
 * The delay of the demo: a read takes 0.2 s, the check of an email 0.8 s, and a save 2 s the first time a route is
 * asked and 0.3 s after, so a newer save is ready to land while an older one is still on its way, and anything that
 * overtook it would show.
 */
export function visibleDelay({ method, path, count }: MockRequest): number {
	if (method === 'GET') return 200;
	if (path === '/api/check-email') return 800;
	return count === 1 ? 2000 : 300;
}

const STORE_PREFIX = 'live-save:';

function wait(ms: number, signal: AbortSignal | null | undefined): Promise<void> {
	return new Promise((resolve, reject) => {
		if (signal?.aborted) return reject(signal.reason);
		const timer = setTimeout(() => {
			signal?.removeEventListener('abort', onAbort);
			resolve();
		}, ms);
		const onAbort = () => {
			clearTimeout(timer);
			reject(signal?.reason);
		};
		signal?.addEventListener('abort', onAbort, { once: true });
	});
}

function json(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
}

async function readBody(init: RequestInit | undefined): Promise<Record<string, unknown>> {
	const body = init?.body;
	if (typeof body === 'string') return JSON.parse(body) as Record<string, unknown>;
	if (body instanceof FormData) return Object.fromEntries(body.entries());
	return {};
}

/**
 * A fake server behind a `fetch` that takes as long as `delay` says and stops when the request's signal aborts, as a
 * real one does.
 *
 * @remarks
 * Drafts, saved fields and saved progress are kept in the `store` and only written once the delay has passed, so a
 * request that is aborted on its way leaves nothing behind. The routes are the ones of the three examples.
 */
export function createMockServer(options: MockServerOptions = {}): { fetch: FormFetch; read(key: string): unknown } {
	const { delay = visibleDelay, store = globalThis.localStorage } = options;
	const counts = new Map<string, number>();

	const read = (key: string): unknown => {
		const text = store.getItem(`${STORE_PREFIX}${key}`);
		return text === null ? null : JSON.parse(text);
	};
	const write = (key: string, value: unknown) => store.setItem(`${STORE_PREFIX}${key}`, JSON.stringify(value));

	const mockFetch: FormFetch = async (input, init) => {
		const path = new URL(String(input), 'http://mock.test').pathname;
		const method = (init?.method ?? 'GET').toUpperCase();
		const route = `${method} ${path.startsWith('/api/drafts/') ? '/api/drafts' : path}`;
		const count = (counts.get(route) ?? 0) + 1;
		counts.set(route, count);
		await wait(delay({ method, path, count }), init?.signal);

		if (path.startsWith('/api/drafts/')) {
			const key = `draft:${path.slice('/api/drafts/'.length)}`;
			if (method === 'PUT') write(key, await readBody(init));
			else if (method === 'DELETE') store.removeItem(`${STORE_PREFIX}${key}`);
			else if (method === 'GET') return read(key) === null ? json({ error: 'No draft' }, 404) : json(read(key));
			return json({ ok: true });
		}
		if (method === 'POST' && path === '/api/check-email') {
			const { value } = await readBody(init);
			return json({ valid: value !== 'taken@example.com', message: 'That address is taken' });
		}
		if ((method === 'PATCH' && path === '/api/profile') || (method === 'PUT' && path === '/api/progress')) {
			write(path, await readBody(init));
			return json({ ok: true });
		}
		if (method === 'POST' && (path === '/api/messages' || path === '/api/signups')) return json({ ok: true });
		return json({ error: `No route for ${method} ${path}` }, 404);
	};

	return { fetch: mockFetch, read };
}
