/** The site's origin when `ECOPAGES_BASE_URL` does not name another. */
export const DEFAULT_SITE_ORIGIN = 'https://schema-engine.com';

/**
 * Canonical origin for the `eco.config.ts` `baseUrl` and the links of the scripts that write public files.
 */
export function configuredSiteOrigin(): string {
	return process.env.ECOPAGES_BASE_URL ?? DEFAULT_SITE_ORIGIN;
}

/**
 * Strips trailing slashes from a site origin so URL interpolation cannot produce `//`.
 */
export function normalizeSiteOrigin(origin: string): string {
	return origin.replace(/\/+$/, '');
}

/**
 * Joins a site origin with a pathname into an absolute URL.
 *
 * @remarks
 * For the scripts that run outside the app, such as the skill copy; a Page builds absolute URLs with
 * `docs.urls.absolute()`.
 */
export function absoluteUrl(pathname: string, origin?: string): string {
	const base = normalizeSiteOrigin(origin ?? configuredSiteOrigin());
	if (!pathname || pathname === '/') {
		return `${base}/`;
	}

	const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
	return `${base}${path}`;
}
