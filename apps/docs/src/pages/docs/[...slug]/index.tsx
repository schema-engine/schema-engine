import { eco } from '@ecopages/core';
import type { DocsEntry } from '@ecopages/docs-kit/config';
import { docsPage } from '@ecopages/docs-kit/page';
import * as content from 'ecopages:content/docs';
import * as server from 'ecopages:content/docs/server';
import { docs } from '@/docs.config';
import { siteLayout } from '@/layouts/site-layout';
import { ReactFormDemoEmbed } from '@/components/react-form-demo/react-form-demo-embed';
import { ReactFormPreview } from '@/components/react-form-demo/react-form-preview.react';

/** Sections whose pages embed React live demos. */
const REACT_DEMO_SECTIONS = ['forms-react/', 'layout/', 'examples/'];

/**
 * Single pages outside those sections that embed React live demos.
 *
 * @remarks
 * `shadcn` marks a page that renders the copied registry source: only those pages load its engine
 * code and stylesheets.
 */
const REACT_DEMO_PAGES: Record<string, { shadcn: boolean }> = {
	'forms-react/components': { shadcn: true },
};

/**
 * @remarks
 * Imported on demand: a static import here would let the page collect the engine's stylesheets for
 * every route, and the docs build then ships them on pages that never show the shadcn example.
 */
async function loadShadcnDemoEmbed() {
	return (await import('@/components/react-form-demo/shadcn-form-demo-embed')).ShadcnFormDemoEmbed;
}

/**
 * The React islands a demo page embeds through `EcoEmbed`, which its compiled MDX does not list, so its browser graph
 * would otherwise ship the server markup without the hydration chunks.
 */
async function reactDemoDependencies({ slug }: DocsEntry) {
	const page = REACT_DEMO_PAGES[slug];
	if (!page && !REACT_DEMO_SECTIONS.some((section) => slug.startsWith(section))) return undefined;
	return {
		components: [ReactFormDemoEmbed, ReactFormPreview, ...(page?.shadcn ? [await loadShadcnDemoEmbed()] : [])],
	};
}

/**
 * The site config of the docs pages: the header's Docs link is left out, since the reader is already in the docs.
 *
 * @remarks
 * Only the site header reads `site.nav`, so the copy changes nothing else: the content, the sidebar and the URLs
 * come from the same config. The home page and the other pages keep the link.
 */
const docsPageSite = { ...docs, site: { ...docs.site, nav: [] } };

/**
 * @remarks
 * The table of contents leaves out the headings of the live form demos: every engine form root carries
 * `data-se-theme`, and listing a heading inside one would also make `RuiToc` give it an `id` at runtime, before React
 * hydrates the island, so the server-rendered heading would mismatch in dev.
 */
export default eco.page(
	docsPage(docsPageSite, content, server, {
		layout: { ...siteLayout, toc: { exclude: '[data-se-theme]' } },
		title: (entry) => `Docs | ${entry.title}`,
		dependencies: reactDemoDependencies,
	}),
);
