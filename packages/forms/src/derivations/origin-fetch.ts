import { isSameOrigin, pageBaseUrl, type FormFetch } from '../lib/form-fetch.js';

/**
 * Why a request of a derivation failed: `origin` (the URL, or a redirect's target, is outside the allowed origins, or is
 * not a plain http(s) URL), `redirect` (a redirect whose target cannot be checked, or too many of them), `status` (a response
 * that is not 2xx), `network` (the request function rejected), `timeout` or `aborted` (the signal the derivation passed
 * ended the request, by a timeout or by anything else).
 */
export type DerivationRequestFailure = 'origin' | 'redirect' | 'status' | 'network' | 'timeout' | 'aborted';

/**
 * What the `fetch` a derivation receives rejects with, except when the run was aborted.
 *
 * @remarks
 * The engine reads `failure` to word the result's issue (`originRefused` for `origin` and `redirect`, `derivationFailed`
 * for the others), so a `derive` that lets it propagate gets the right issue. `message` is for the development log: it never
 * holds the URL, which may carry what the user typed, only the origin that was refused or the status.
 */
export class DerivationRequestError extends Error {
	readonly failure: DerivationRequestFailure;
	/** The origin that was refused, for `origin`. */
	readonly origin?: string;
	/** The status of the response, for `status`. */
	readonly status?: number;

	constructor(
		failure: DerivationRequestFailure,
		detail: { readonly origin?: string; readonly status?: number } = {},
	) {
		super(MESSAGES[failure](detail));
		this.name = 'DerivationRequestError';
		this.failure = failure;
		this.origin = detail.origin;
		this.status = detail.status;
	}
}

const MESSAGES: Record<DerivationRequestFailure, (detail: { origin?: string; status?: number }) => string> = {
	origin: ({ origin }) =>
		`A derivation may not reach ${origin ? `'${origin}'` : 'a URL it cannot resolve'}: it is not the page's origin or one of derivationOrigins.`,
	redirect: () => 'A derivation request was redirected somewhere that cannot be checked against derivationOrigins.',
	status: ({ status }) => `A derivation request got the status ${status}.`,
	network: () => 'A derivation request failed before it got a response.',
	timeout: () => 'A derivation request ended because the signal the derivation passed timed out.',
	aborted: () => 'A derivation request ended because the signal the derivation passed was aborted.',
};

/** What a request of the `fetch` a derivation receives may follow before it is refused. */
const MAX_REDIRECTS = 10;

const REDIRECTS: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

/**
 * The origins a form may reach, in the form `URL.origin` writes them.
 *
 * @remarks
 * Each entry must be an http or https origin and nothing more (scheme, host and optional port), so a path or query that
 * suggests the list restricts a prefix is refused instead of widened, and so is a scheme a request function may treat
 * differently (`blob:`, `ws:`, `ftp:`). A trailing slash is accepted and dropped, and so is a repeat. Throws an `Error`
 * naming `derivationOrigins` and the entry.
 */
export function normalizeOrigins(origins: readonly string[]): readonly string[] {
	return [
		...new Set(
			origins.map((entry) => {
				const url = resolveUrl(entry, undefined);
				if (url && isWebUrl(url) && url.href === `${url.origin}/`) return url.origin;
				throw new Error(
					`derivationOrigins takes http or https origins such as 'https://api.example.com', with no path, query, fragment or credentials. Got '${entry}'.`,
				);
			}),
		),
	];
}

/**
 * What `start` gives, or a rejection with the reason of `signal` as soon as it aborts, whether or not the work heeds it.
 *
 * @remarks
 * The listener is installed before `start` runs, so a request function that aborts the signal as it starts is heard. The work
 * checks the signal before it asks for anything, which is how a signal that is already aborted starts nothing. The work's
 * own rejection is always observed, also when the abort won.
 */
function untilAborted<T>(signal: AbortSignal, start: () => Promise<T>): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const abort = (): void => reject(signal.reason);
		signal.addEventListener('abort', abort, { once: true });
		const done = (): void => signal.removeEventListener('abort', abort);
		start().then(
			(value) => {
				done();
				resolve(value);
			},
			(error: unknown) => {
				done();
				reject(error);
			},
		);
	});
}

/** Whether a URL is a plain web address: http or https, with no username or password in it. */
function isWebUrl(url: URL): boolean {
	return (url.protocol === 'http:' || url.protocol === 'https:') && url.username === '' && url.password === '';
}

/** `input` as a URL against `base`, or `undefined` when it is none. */
function resolveUrl(input: string | URL, base: string | URL | undefined): URL | undefined {
	try {
		return new URL(input, base);
	} catch {
		return undefined;
	}
}

/** The request of the next hop of a redirect: a `GET` without a body where `fetch` makes it one, and no credentials for another origin. */
function nextHop(current: RequestInit, status: number, from: URL, to: URL): RequestInit {
	const method = (current.method ?? 'GET').toUpperCase();
	const asGet = status === 303 ? method !== 'HEAD' : (status === 301 || status === 302) && method === 'POST';
	const hop = asGet ? { ...current, method: 'GET', body: undefined } : { ...current };
	if (from.origin === to.origin) return hop;
	const headers = new Headers(hop.headers);
	headers.delete('authorization');
	return { ...hop, headers };
}

/**
 * The request function a derivation receives for one run: the engine's `fetch`, inside the origin policy of the form.
 *
 * @remarks
 * A request may reach the page's own origin and the `origins`, nothing else, and where there is no page (a server) only
 * `origins`. It asks the request function not to follow redirects and follows them itself, so each hop is checked: a redirect to an
 * origin outside the set is refused, and so is one it cannot inspect (a browser hides the target of a manual redirect)
 * or more than ten. A response that is not 2xx rejects with its status, so `derive` does not read an error body as an
 * answer. Every request ends with `signal`, even when the request function ignores it, which keeps a `derive` that
 * awaits it from holding its lane after the run was superseded.
 */
export function derivationFetch(
	base: FormFetch,
	{ origins, signal }: { readonly origins: readonly string[]; readonly signal: AbortSignal },
): FormFetch {
	const listed = new Set(origins);
	const reachable = (url: URL): boolean => isWebUrl(url) && (listed.has(url.origin) || isSameOrigin(url));

	async function send(input: string | URL, init: RequestInit | undefined, until: AbortSignal): Promise<Response> {
		let url = resolveUrl(input, pageBaseUrl());
		let current: RequestInit = { ...init, redirect: 'manual', signal: until };
		for (let hops = 0; hops <= MAX_REDIRECTS; hops += 1) {
			until.throwIfAborted();
			if (!url || !reachable(url)) {
				throw new DerivationRequestError('origin', url && isWebUrl(url) ? { origin: url.origin } : {});
			}
			let response: Response;
			try {
				response = await base(url.href, current);
			} catch (error) {
				if (until.aborted || error instanceof DerivationRequestError) throw error;
				throw new DerivationRequestError('network');
			}
			if (response.type === 'opaqueredirect' || response.redirected) throw new DerivationRequestError('redirect');
			const location = REDIRECTS.has(response.status) ? response.headers.get('location') : null;
			if (location === null) {
				if (!response.ok) throw new DerivationRequestError('status', { status: response.status });
				return response;
			}
			const next = resolveUrl(location, url);
			if (!next) throw new DerivationRequestError('redirect');
			current = nextHop(current, response.status, url, next);
			url = next;
		}
		throw new DerivationRequestError('redirect');
	}

	return async (input, init) => {
		const own = init?.signal;
		const until = own ? AbortSignal.any([own, signal]) : signal;
		try {
			return await untilAborted(until, () => send(input, init, until));
		} catch (error) {
			if (own?.aborted && !signal.aborted) {
				throw new DerivationRequestError(
					(own.reason as { readonly name?: unknown } | null)?.name === 'TimeoutError' ? 'timeout' : 'aborted',
				);
			}
			throw error;
		}
	};
}
