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
		const { request, calls } = routed({ '/api/p': ok, [`${page}/api/p`]: ok });
		const fetch = derivationFetch(request, { origins: [], signal: idle() });
		await fetch('/api/p');
		await fetch(`${page}/api/p`);
		await failure(fetch('https://other.example.com/p'));
		expect(calls).toHaveLength(2);
	});

	test('reaches nothing but the listed origins where there is no page, and a relative URL is refused', async () => {
		const { request, calls } = routed({ '/api/p': ok, [`${api}/p`]: ok });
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

	test('also follows the signal the derivation passed', async () => {
		const mine = new AbortController();
		const { request, calls } = routed({ [`${api}/p`]: () => new Promise<Response>(() => undefined) });
		const fetch = derivationFetch(request, { origins: [api], signal: idle() });
		const answer = fetch(`${api}/p`, { signal: mine.signal });
		await Promise.resolve();
		mine.abort(new Error('mine'));
		await expect(answer).rejects.toThrow('mine');
		expect(calls[0]?.init?.signal?.aborted).toBe(true);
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
		['a path', `${api}/v1`],
		['text that is no URL', 'api.example.com'],
		['an origin that is opaque', 'data:text/plain,hi'],
		['a query', `${api}?a=1`],
		['nothing', ''],
	])('refuse %s, naming the option', (_label, entry) => {
		expect(() => normalizeOrigins([entry])).toThrow(/derivationOrigins/);
	});
});
