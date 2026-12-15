import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { SITE_GITHUB } from '../../src/docs.config';
import { CONTACT_EMAIL, DEFAULT_SITE_ORIGIN } from '../../src/lib/docs/site-meta';

const client = join(import.meta.dirname, '../..', 'dist', 'client');

const read = (file: string): string => readFileSync(join(client, file), 'utf8');

function jsonLdBlocks(html: string): Record<string, unknown>[] {
	return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(
		(match) => JSON.parse(match[1]!) as Record<string, unknown>,
	);
}

function visibleText(html: string): string {
	const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
	return main
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Checks the files of a built site: the pages, sitemap and JSON-LD under `dist/client`.
 *
 * @remarks
 * It runs in the e2e project, after the build: the project's global setup starts a preview that builds the site
 * first, so a missing build fails these checks instead of skipping them. The expected origin is the default one, so a
 * build with `ECOPAGES_BASE_URL` set fails.
 */
describe('built site', () => {
	describe.each(['about', 'contact', 'privacy'])('/%s/', (name) => {
		const html = () => read(`${name}/index.html`);

		test('is a page with a heading and more than 500 characters of prose', () => {
			expect(html()).toMatch(/<h1[^>]*>/);
			expect(visibleText(html()).length).toBeGreaterThan(500);
		});

		test('is canonical at its own URL', () => {
			expect(html()).toContain(`<link rel="canonical" href="${DEFAULT_SITE_ORIGIN}/${name}/"`);
		});

		test('is in the sitemap', () => {
			expect(read('sitemap.xml')).toContain(`${DEFAULT_SITE_ORIGIN}/${name}/`);
		});
	});

	test('the homepage describes the Organization, with its email and repository, and no address or telephone', () => {
		const organization = jsonLdBlocks(read('index.html')).find((block) => block['@type'] === 'Organization');
		expect(organization).toEqual({
			'@context': 'https://schema.org',
			'@type': 'Organization',
			name: 'Schema Engine',
			url: `${DEFAULT_SITE_ORIGIN}/`,
			logo: `${DEFAULT_SITE_ORIGIN}/favicon/apple-touch-icon.png`,
			email: CONTACT_EMAIL,
			sameAs: [SITE_GITHUB],
		});
	});

	test('the homepage keeps its SoftwareApplication JSON-LD', () => {
		expect(jsonLdBlocks(read('index.html')).some((block) => block['@type'] === 'SoftwareApplication')).toBe(true);
	});

	test('every page links the trust pages in its footer and the privacy policy in its head', () => {
		for (const file of ['index.html', 'docs/schema-engine/introduction/index.html', 'about/index.html']) {
			const html = read(file);
			expect(html).toContain('rel="privacy-policy"');
			for (const name of ['about', 'contact', 'privacy']) {
				expect(html).toContain(`href="/${name}/"`);
			}
		}
	});
});
