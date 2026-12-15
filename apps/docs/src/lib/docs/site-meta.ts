/** The site's origin when `ECOPAGES_BASE_URL` does not name another. */
export const DEFAULT_SITE_ORIGIN = 'https://schema-engine.com';

/** Canonical origin for the `eco.config.ts` `baseUrl`. */
export function configuredSiteOrigin(): string {
	return process.env.ECOPAGES_BASE_URL ?? DEFAULT_SITE_ORIGIN;
}

/** The maintainer's public address, on the contact and privacy pages and in the Organization JSON-LD. */
export const CONTACT_EMAIL = 'andrea.zanenghi@gmail.com';
