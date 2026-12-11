import { eco, mergePageDependencies } from '@ecopages/core';
import { docsPage } from '@ecopages/docs-kit/page';
import * as content from 'ecopages:content/docs';
import * as server from 'ecopages:content/docs/server';
import { docs } from '@/docs.config';
import { DocsLayout } from '@/layouts/docs-layout';
import { HOME_CRUMB } from '@/layouts/site-layout';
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
 * @remarks
 * MDX entries only contribute their own module identity to
 * `getEntryDependencies`. Embedded React islands (`EcoEmbed` of
 * `ReactFormPreview`) must be merged explicitly or the page browser graph
 * ships SSR markup without hydration chunks.
 */
async function resolveDocsEntryDependencies(slug: string) {
	const entryDependencies = await server.getEntryDependencies(slug);
	const page = REACT_DEMO_PAGES[slug];
	if (!page && !REACT_DEMO_SECTIONS.some((section) => slug.startsWith(section))) {
		return entryDependencies;
	}
	return mergePageDependencies(entryDependencies, {
		components: [ReactFormDemoEmbed, ReactFormPreview, ...(page?.shadcn ? [await loadShadcnDemoEmbed()] : [])],
	});
}

const page = docsPage(docs, content, server, {
	layout: { home: HOME_CRUMB },
	title: (entry) => `Docs | ${entry.title}`,
});

/**
 * The kit's docs Page, with the site's Layout and the React demos' dependencies.
 *
 * @remarks
 * The kit's Page gives the paths, the props, the metadata and the render. Its Layout is replaced by the site's, which
 * passes the same props, and its dependencies by the entry's own with the React islands the demo pages embed.
 */
export default eco.page({
	...page,
	layout: {
		component: DocsLayout,
		props: ({ params }) => {
			const slug = [params?.slug ?? []].flat().join('/');
			const entry = content.entries.find((candidate) => candidate.slug === slug);
			return entry ? { currentPath: docs.urls.page(entry), markdownTwin: docs.urls.markdownTwin(entry) } : {};
		},
	},
	dependencies: ({ props }) => resolveDocsEntryDependencies(props.slug),
});
