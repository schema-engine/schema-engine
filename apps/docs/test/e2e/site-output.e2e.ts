import { describe, expect, inject, test } from 'vitest';
import { SITE_GITHUB } from '../../src/docs.config';
import { configuredSiteOrigin } from '../../src/lib/docs/site-meta';

const origin = configuredSiteOrigin();

async function read(path: string): Promise<string> {
	const response = await fetch(new URL(path, inject('docsBaseUrl')));
	expect(response.ok, `GET ${path}`).toBe(true);
	return response.text();
}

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

describe('built site', () => {
	describe.each(['about', 'contact', 'privacy'])('/%s/', (name) => {
		const html = () => read(`/${name}/`);

		test('is a page with a heading and more than 500 characters of prose', async () => {
			expect(await html()).toMatch(/<h1[^>]*>/);
			expect(visibleText(await html()).length).toBeGreaterThan(500);
		});

		test('is canonical at its own URL', async () => {
			expect(await html()).toContain(`<link rel="canonical" href="${origin}/${name}/"`);
		});

		test('is in the sitemap', async () => {
			expect(await read('/sitemap.xml')).toContain(`${origin}/${name}/`);
		});
	});

	test('the homepage describes the Organization, with its repository, and no email, address or telephone', async () => {
		const organization = jsonLdBlocks(await read('/')).find((block) => block['@type'] === 'Organization');
		expect(organization).toEqual({
			'@context': 'https://schema.org',
			'@type': 'Organization',
			name: 'Schema Engine',
			url: `${origin}/`,
			logo: `${origin}/favicon/apple-touch-icon.png`,
			sameAs: [SITE_GITHUB],
		});
	});

	test('the homepage keeps its SoftwareApplication JSON-LD', async () => {
		expect(jsonLdBlocks(await read('/')).some((block) => block['@type'] === 'SoftwareApplication')).toBe(true);
	});

	test('every page links the trust pages in its footer and the privacy policy in its head', async () => {
		for (const path of ['/', '/docs/schema-engine/introduction/', '/about/']) {
			const html = await read(path);
			expect(html).toContain('rel="privacy-policy"');
			for (const name of ['about', 'contact', 'privacy']) {
				expect(html).toContain(`href="/${name}/"`);
			}
		}
	});
});
