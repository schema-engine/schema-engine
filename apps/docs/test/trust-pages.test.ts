import '@ecopages/radiant/server/install-ssr-runtime';
import { renderToString } from '@ecopages/jsx/server';
import type { JsxRenderable } from '@ecopages/jsx';
import { describe, expect, test } from 'vitest';
import { docs, SITE_GITHUB, SITE_ISSUES } from '../src/docs.config';
import about from '../src/pages/about';
import contact from '../src/pages/contact';
import privacy from '../src/pages/privacy';

type RenderedPage = {
	(props: Record<string, never>): JsxRenderable;
	metadata: (context: { props: Record<string, never> }) => { title: string; description: string; url?: string };
};

const pages: Record<'about' | 'contact' | 'privacy', RenderedPage> = {
	about: about as unknown as RenderedPage,
	contact: contact as unknown as RenderedPage,
	privacy: privacy as unknown as RenderedPage,
};

function textOf(page: RenderedPage): string {
	return renderToString(page({}))
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

describe('site identity', () => {
	test('names the organization with its repository and no email, address or telephone', () => {
		expect(docs.site.organization).toEqual({
			name: 'Schema Engine',
			url: '/',
			logo: '/favicon/apple-touch-icon.png',
			sameAs: [SITE_GITHUB],
		});
	});

	test('links the three trust pages, spelled as the Page URLs the build writes', () => {
		expect(docs.site.trust).toEqual({ about: '/about/', contact: '/contact/', privacy: '/privacy/' });
	});
});

describe.each(Object.entries(pages))('/%s', (name, page) => {
	test('is served at the path the footer links', () => {
		expect(page.metadata({ props: {} }).url).toBe(docs.site.trust?.[name as keyof typeof pages]);
	});

	test('has a heading and more than 500 characters of prose', () => {
		const html = renderToString(page({}));
		expect(html).toContain('<h1>');
		expect(textOf(page).length).toBeGreaterThan(500);
	});
});

test('the privacy page names the analytics, and both pages send the reader to the issues', () => {
	expect(textOf(pages.privacy)).toContain('Umami');
	for (const page of [pages.contact, pages.privacy]) {
		expect(renderToString(page({}))).toContain(`href="${SITE_ISSUES}"`);
	}
});

test('no trust page publishes an email address', () => {
	for (const page of Object.values(pages)) {
		expect(renderToString(page({}))).not.toMatch(/mailto:|[\w.+-]+@[\w-]+\.\w+/);
	}
});
