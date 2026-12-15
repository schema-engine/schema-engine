import '@ecopages/radiant/server/install-ssr-runtime';
import { renderToString } from '@ecopages/jsx/server';
import type { JsxRenderable } from '@ecopages/jsx';
import { describe, expect, test } from 'vitest';
import { docs, SITE_GITHUB, SITE_ISSUES } from '../src/docs.config';
import { CONTACT_EMAIL } from '../src/lib/docs/site-meta';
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
	test('names the organization with its contact address and repository', () => {
		expect(docs.site.organization).toEqual({
			name: 'Schema Engine',
			url: '/',
			logo: '/favicon/apple-touch-icon.png',
			email: CONTACT_EMAIL,
			sameAs: [SITE_GITHUB],
		});
		expect(docs.site.organization).not.toHaveProperty('address');
		expect(docs.site.organization).not.toHaveProperty('telephone');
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

test('the privacy page tells the truth about analytics and the contact page gives the address', () => {
	expect(textOf(pages.privacy)).toContain('Umami');
	expect(textOf(pages.privacy)).toContain(CONTACT_EMAIL);
	expect(textOf(pages.contact)).toContain(CONTACT_EMAIL);
	expect(textOf(pages.contact)).toContain('github.com/schema-engine/schema-engine/issues');
	expect(renderToString(pages.contact({}))).toContain(`href="${SITE_ISSUES}"`);
});
