import { afterEach, describe, expect, test, vi } from 'vitest';
import { derivationFetch, DerivationRequestError, normalizeOrigins } from '@/derivations/origin-fetch';
import type { FormFetch } from '@/lib/form-fetch';

const page = 'https://app.example.com';
const api = 'https://api.example.com';

afterEach(() => {
	vi.unstubAllGlobals();
});

/** A request function that answers each URL it is asked for from `routes`, and records the calls. */
function routed(routes: Record<string, () => Response | Promise<Response>>) {
	const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
	const request: FormFetch = async (input, init) => {
		const url = String(input);
		calls.push({ url, init });
		const route = routes[url];
		if (!route) throw new TypeError('Failed to fetch');
		return route();
	};
	return { calls, request };
}

const ok = () => new Response('{"a":1}');
const redirect = (status: number, location: string) => () => new Response(null, { status, headers: { location } });
const failure = async (work: Promise<unknown>): Promise<DerivationRequestError> => {
	const error = await work.then(
		() => undefined,
		(thrown: unknown) => thrown,
	);
	expect(error).toBeInstanceOf(DerivationRequestError);
	return error as DerivationRequestError;
};
const idle = () => new AbortController().signal;

describe('the fetch a derivation receives', () => {
	test('reaches a listed origin and gives its response unchanged', async () => {
		const { request, calls } = routed({ [`${api}/p`]: ok });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		const response = await fetch(`${api}/p`, { method: 'POST', body: 'x' });
		expect(await response.json()).toEqual({ a: 1 });
		expect(calls).toHaveLength(1);
		expect(calls[0]?.init).toMatchObject({ method: 'POST', body: 'x' });
	});

	test('refuses an origin that is not listed, and sends nothing', async () => {
		const { request, calls } = routed({ 'https://evil.example.com/p': ok });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		const error = await failure(fetch('https://evil.example.com/p'));
		expect(error).toMatchObject({ failure: 'origin', origin: 'https://evil.example.com' });
		expect(calls).toHaveLength(0);
	});

	test('reaches the page origin without listing it, and a relative URL resolves against the page', async () => {
		vi.stubGlobal('location', { href: `${page}/quote` });
		const { request, calls } = routed({ [`${page}/api/p`]: ok });
		const fetch = derivationFetch(request, { origins: [], signal: idle() });
		await fetch('/api/p');
		await fetch(`${page}/api/p`);
		await failure(fetch('https://other.example.com/p'));
		expect(calls.map(({ url }) => url)).toEqual([`${page}/api/p`, `${page}/api/p`]);
	});

	test('reaches nothing but the listed origins where there is no page, and a relative URL is refused', async () => {
		const { request, calls } = routed({ [`${api}/p`]: ok });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		expect(await failure(fetch('/api/p'))).toMatchObject({ failure: 'origin' });
		await fetch(`${api}/p`);
		expect(calls).toHaveLength(1);
	});

	test('refuses a redirect to an origin that is not listed, after one request', async () => {
		const { request, calls } = routed({
			[`${api}/p`]: redirect(302, 'https://evil.example.com/steal'),
			'https://evil.example.com/steal': ok,
		});
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		expect(await failure(fetch(`${api}/p`))).toMatchObject({
			failure: 'origin',
			origin: 'https://evil.example.com',
		});
		expect(calls.map(({ url }) => url)).toEqual([`${api}/p`]);
	});

	test('asks to see a redirect instead of following it, and follows one that stays inside the origins', async () => {
		const { request, calls } = routed({
			[`${api}/p`]: redirect(301, '/v2/p'),
			[`${api}/v2/p`]: ok,
		});
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		const response = await fetch(`${api}/p`, { method: 'GET' });
		expect(response.status).toBe(200);
		expect(calls.map(({ url }) => url)).toEqual([`${api}/p`, `${api}/v2/p`]);
		expect(calls.every(({ init }) => init?.redirect === 'manual')).toBe(true);
	});

	test('follows a 303 as a GET without the body, and keeps method and body on a 307', async () => {
		const { request, calls } = routed({
			[`${api}/a`]: redirect(303, `${api}/b`),
			[`${api}/b`]: ok,
			[`${api}/c`]: redirect(307, `${api}/d`),
			[`${api}/d`]: ok,
		});
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		await fetch(`${api}/a`, { method: 'POST', body: 'x' });
		await fetch(`${api}/c`, { method: 'POST', body: 'x' });
		expect(calls[1]?.init).toMatchObject({ method: 'GET', body: undefined });
		expect(calls[3]?.init).toMatchObject({ method: 'POST', body: 'x' });
	});

	test('drops the authorization header on a hop to another listed origin', async () => {
		const { request, calls } = routed({
			[`${api}/a`]: redirect(302, 'https://cdn.example.com/b'),
			'https://cdn.example.com/b': ok,
		});
		const fetch = derivationFetch(request, { origins: [api, 'https://cdn.example.com'], signal: idle() });
		await fetch(`${api}/a`, { headers: { authorization: 'secret', accept: 'application/json' } });
		expect(new Headers(calls[0]?.init?.headers).get('authorization')).toBe('secret');
		expect(new Headers(calls[1]?.init?.headers).get('authorization')).toBeNull();
		expect(new Headers(calls[1]?.init?.headers).get('accept')).toBe('application/json');
	});

	test('refuses a redirect it cannot see the target of, as a browser hides it', async () => {
		const hidden = new Response(null);
		Object.defineProperty(hidden, 'type', { value: 'opaqueredirect' });
		const { request } = routed({ [`${api}/p`]: () => hidden });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		expect(await failure(fetch(`${api}/p`))).toMatchObject({ failure: 'redirect' });
	});

	test('refuses a loop of redirects', async () => {
		const { request, calls } = routed({ [`${api}/p`]: redirect(302, `${api}/p`) });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		expect(await failure(fetch(`${api}/p`))).toMatchObject({ failure: 'redirect' });
		expect(calls.length).toBeLessThanOrEqual(11);
	});

	test.each([404, 500, 503])('rejects a %i response with its status', async (status) => {
		const { request } = routed({ [`${api}/p`]: () => new Response('nope', { status }) });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		expect(await failure(fetch(`${api}/p`))).toMatchObject({ failure: 'status', status });
	});

	test('rejects a network failure as one, naming nothing of the request', async () => {
		const { request } = routed({});
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		const error = await failure(fetch(`${api}/p?salary=52000`));
		expect(error).toMatchObject({ failure: 'network' });
		expect(error.message).not.toContain('52000');
	});

	test('rejects as soon as the run is aborted, whether or not the request function heeds the signal', async () => {
		const run = new AbortController();
		const { request, calls } = routed({ [`${api}/p`]: () => new Promise<Response>(() => undefined) });
		const fetch = derivationFetch(request, { origins: [api], signal: run.signal });
		const answer = fetch(`${api}/p`);
		await Promise.resolve();
		expect(calls[0]?.init?.signal?.aborted).toBe(false);
		run.abort();
		await expect(answer).rejects.toBe(run.signal.reason);
		expect(calls[0]?.init?.signal?.aborted).toBe(true);
	});

	test('rejects at once, sending nothing, for a run that is aborted already', async () => {
		const run = new AbortController();
		run.abort();
		const { request, calls } = routed({ [`${api}/p`]: ok });
		const fetch = derivationFetch(request, { origins: [api], signal: run.signal });
		await expect(fetch(`${api}/p`)).rejects.toBe(run.signal.reason);
		expect(calls).toHaveLength(0);
	});

	test('also follows the signal the derivation passed, and says it was the derivation that ended the request', async () => {
		const mine = new AbortController();
		const { request, calls } = routed({ [`${api}/p`]: () => new Promise<Response>(() => undefined) });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		const answer = fetch(`${api}/p`, { signal: mine.signal });
		await Promise.resolve();
		mine.abort(new Error('mine'));
		expect(await failure(answer)).toMatchObject({ failure: 'aborted' });
		expect(calls[0]?.init?.signal?.aborted).toBe(true);
	});

	test('names a timeout of the derivation as one, and no text of the browser reaches the error', async () => {
		const { request } = routed({ [`${api}/p`]: () => new Promise<Response>(() => undefined) });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		const timeout = new DOMException('The operation timed out.', 'TimeoutError');
		const error = await failure(fetch(`${api}/p`, { signal: AbortSignal.abort(timeout) }));
		expect(error).toMatchObject({ failure: 'timeout' });
		expect(error.message).not.toContain('operation timed out');
	});
});

describe('the URL the engine checks is the one it sends', () => {
	test('is resolved once, so a URL whose text changes between the check and the request cannot reach another origin', async () => {
		const { request, calls } = routed({ [`${api}/p`]: ok, 'https://evil.example.com/p': ok });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		let reads = 0;
		const shifting = { toString: () => (reads++ === 0 ? `${api}/p` : 'https://evil.example.com/p') };
		await fetch(shifting as unknown as string);
		expect(calls.map(({ url }) => url)).toEqual([`${api}/p`]);
	});

	test.each([
		['a blob URL of a listed origin', `blob:${api}/6f1f0a52-4f8b-4a0e-9d57-2f3b6c1d9a10`],
		['a data URL', 'data:text/plain,hi'],
		['a URL with credentials', 'https://user:secret@api.example.com/p'],
		['a URL with a password only', 'https://:secret@api.example.com/p'],
		['an ftp URL', 'ftp://api.example.com/p'],
	])('refuses %s, and sends nothing', async (_label, url) => {
		const { request, calls } = routed({});
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		expect(await failure(fetch(url))).toMatchObject({ failure: 'origin' });
		expect(calls).toHaveLength(0);
	});

	test('does not put the credentials of a refused URL in the error', async () => {
		const { request } = routed({});
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		const error = await failure(fetch('https://user:secret@api.example.com/p'));
		expect(JSON.stringify(error)).not.toContain('secret');
		expect(error.message).not.toContain('secret');
	});

	test('refuses a redirect to a URL with credentials, after the first hop', async () => {
		const { request, calls } = routed({
			[`${api}/p`]: redirect(302, 'https://user:secret@api.example.com/next'),
		});
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		expect(await failure(fetch(`${api}/p`))).toMatchObject({ failure: 'origin' });
		expect(calls).toHaveLength(1);
	});

	test('refuses a response that says it was redirected, since a request function that ignored redirect: manual followed it unchecked', async () => {
		const followed = () => Object.defineProperty(new Response('{"a":1}'), 'redirected', { value: true });
		const { request } = routed({ [`${api}/p`]: followed });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		expect(await failure(fetch(`${api}/p`))).toMatchObject({ failure: 'redirect' });
	});
});

describe('a request the run ends before the request function answers', () => {
	test('rejects when the request function aborts the signal as it starts and never answers', async () => {
		const run = new AbortController();
		const request: FormFetch = () => {
			run.abort(new Error('ended'));
			return new Promise<Response>(() => undefined);
		};
		const fetch = derivationFetch(request, { origins: [api], signal: run.signal });
		await expect(fetch(`${api}/p`)).rejects.toThrow('ended');
	});

	test('observes a rejection of the request function that comes after the abort won', async () => {
		const run = new AbortController();
		const request: FormFetch = () => {
			run.abort(new Error('ended'));
			return Promise.reject(new Error('late failure'));
		};
		const fetch = derivationFetch(request, { origins: [api], signal: run.signal });
		await expect(fetch(`${api}/p`)).rejects.toThrow('ended');
		await new Promise((resolve) => setTimeout(resolve, 0));
	});

	test('does not call the request function when the signal of the derivation is already aborted', async () => {
		const { request, calls } = routed({ [`${api}/p`]: ok });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		await failure(fetch(`${api}/p`, { signal: AbortSignal.abort() }));
		expect(calls).toHaveLength(0);
	});
});

describe('the origins an engine lists', () => {
	test('are written as origins: a trailing slash is allowed, a repeat is dropped and the URL parser sets the case', () => {
		expect(normalizeOrigins([`${api}/`, api, 'HTTPS://CDN.example.com', 'http://localhost:3000'])).toEqual([
			api,
			'https://cdn.example.com',
			'http://localhost:3000',
		]);
	});

	test.each([
		['a websocket origin', 'wss://api.example.com'],
		['an ftp origin', 'ftp://api.example.com'],
		['an origin with credentials', 'https://user:secret@api.example.com'],
		['a blob URL', `blob:${api}/6f1f0a52-4f8b-4a0e-9d57-2f3b6c1d9a10`],
	])('refuse %s, naming the entry', (_label, entry) => {
		expect(() => normalizeOrigins([entry])).toThrow(entry.replace(/\/$/, ''));
	});

	test.each([
		['a path', `${api}/v1`],
		['text that is no URL', 'api.example.com'],
		['an origin that is opaque', 'data:text/plain,hi'],
		['a query', `${api}?a=1`],
		['nothing', ''],
	])('refuse %s, naming the option', (_label, entry) => {
		expect(() => normalizeOrigins([entry])).toThrow(/derivationOrigins/);
	});
});
