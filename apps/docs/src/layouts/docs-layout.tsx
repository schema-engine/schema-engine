import type { LayoutProps } from '@ecopages/core';
import type { JsxRenderable } from '@ecopages/jsx';
import { buildDocsCrumbs, type DocsCrumb, type DocsNav } from '@ecopages/docs-kit/components';
import {
	CopyForLlm,
	DocsBody,
	DocsPagination,
	DocsSearchPalette,
	DocsSidebarTriggers,
	SiteActions,
	SiteHeader,
	type DocsPageLayoutProps,
} from '@ecopages/docs-kit/layouts';
import {
	RuiBreadcrumb,
	RuiBreadcrumbItem,
	RuiBreadcrumbLink,
	RuiBreadcrumbList,
	RuiBreadcrumbPage,
	RuiBreadcrumbSeparator,
} from '@ecopages/radiant-ui/breadcrumb';
import {
	RuiSidebar,
	RuiSidebarContent,
	RuiSidebarFooter,
	RuiSidebarGroup,
	RuiSidebarGroupHeader,
	RuiSidebarInset,
	RuiSidebarMenu,
	RuiSidebarMenuButton,
	RuiSidebarMenuItem,
	RuiSidebarProvider,
	RuiSidebarSeparator,
} from '@ecopages/radiant-ui/sidebar';
import { RuiToc } from '@ecopages/radiant-ui/toc';
import { entries } from 'ecopages:content/docs';
import { ExperimentalBadge } from '@/components/experimental-badge';
import { docs } from '@/docs.config';
import { HOME_CRUMB, VersionChip } from './site-layout';
import { Logo } from '@/components/logo/logo';

const ECO_NAVIGATION_EVENTS = 'eco:page-load,eco:after-swap';
const DOCS_SIDEBAR_ID = 'docs-sidebar';

/**
 * Page-section headings for the "On this page" list.
 *
 * @remarks
 * Every engine form root carries `data-se-theme`, so a heading inside a rendered form demo is
 * not a page section. Listing it would also make `RuiToc` give it an `id` at runtime, before
 * React hydrates the island, and the server-rendered heading then mismatches in dev.
 */
const TOC_HEADING_SELECTOR = 'h2:not([data-se-theme] *),h3:not([data-se-theme] *)';

/** The docs sidebar, built once from the collection. */
export const docsNav: DocsNav = docs.nav(entries);

/** The Site Paths of the pages whose frontmatter marks them `status: experimental`. */
const experimentalPaths = new Set(
	entries.filter((entry) => entry.status === 'experimental').map((entry) => docs.urls.page(entry)),
);

/** The breadcrumb trail of the docs page at `currentPath`, from the home crumb to the page. */
export function docsCrumbs(currentPath: string | undefined): DocsCrumb[] {
	return buildDocsCrumbs(docsNav, currentPath, { home: HOME_CRUMB });
}

function DocsSidebarNav(): JsxRenderable {
	return (
		<>
			{docsNav.sections.map((section, index) => (
				<>
					{index > 0 ? <RuiSidebarSeparator aria-label="Section divider" /> : null}
					<RuiSidebarGroup aria-label={section.title}>
						<RuiSidebarGroupHeader
							label={
								<>
									<span class="rui-sidebar__group-icon">{section.icon}</span>
									<span>{section.title}</span>
								</>
							}
						/>
						<RuiSidebarMenu aria-label={`${section.title} links`}>
							{section.items.map((page) => (
								<RuiSidebarMenuItem>
									<RuiSidebarMenuButton as="a" href={docs.urls.href(page.href)}>
										{experimentalPaths.has(page.href) ? (
											<span class="docs-nav-label">
												{page.title}
												<ExperimentalBadge />
											</span>
										) : (
											page.title
										)}
									</RuiSidebarMenuButton>
								</RuiSidebarMenuItem>
							))}
						</RuiSidebarMenu>
					</RuiSidebarGroup>
				</>
			))}
		</>
	);
}

function DocsBreadcrumb({ currentPath }: { currentPath: string | undefined }): JsxRenderable {
	const crumbs = docsCrumbs(currentPath);
	return crumbs.length === 0 ? null : (
		<div class="docs-breadcrumb">
			<RuiBreadcrumb label="Page location">
				<RuiBreadcrumbList>
					{crumbs.map((crumb, index) => (
						<>
							{index > 0 ? <RuiBreadcrumbSeparator /> : null}
							<RuiBreadcrumbItem>
								{index < crumbs.length - 1 ? (
									<RuiBreadcrumbLink href={docs.urls.href(crumb.href)}>
										{crumb.label}
									</RuiBreadcrumbLink>
								) : (
									<>
										<RuiBreadcrumbPage>{crumb.label}</RuiBreadcrumbPage>
										{experimentalPaths.has(crumb.href) ? <ExperimentalBadge /> : null}
									</>
								)}
							</RuiBreadcrumbItem>
						</>
					))}
				</RuiBreadcrumbList>
			</RuiBreadcrumb>
		</div>
	);
}

/**
 * The Layout of a docs page: the kit's header, body, pagination and Copy for LLM around the site's sidebar,
 * breadcrumb and table of contents.
 *
 * @remarks
 * Not the kit's `docsLayout()`, for two things it does not offer: the flask beside an experimental page in the
 * sidebar and the breadcrumb, and a table of contents that leaves out the headings of the live form demos.
 */
export function DocsLayout({
	children,
	currentPath,
	markdownTwin,
}: LayoutProps<JsxRenderable> & DocsPageLayoutProps): JsxRenderable {
	return (
		<DocsBody>
			<RuiSidebarProvider
				layout="docs"
				class="docs-layout"
				siteHeader={
					<SiteHeader
						docs={docs}
						logo={<Logo />}
						afterBrand={<VersionChip />}
						search={<DocsSearchPalette docs={docs} />}
						start={<DocsSidebarTriggers sidebarId={DOCS_SIDEBAR_ID} />}
					/>
				}
				sidebar={
					<RuiSidebar
						id={DOCS_SIDEBAR_ID}
						data={{ ecoPersist: DOCS_SIDEBAR_ID }}
						collapsible="off"
						defaultWidth={250}
						mobileBreakpoint={768}
						mobileDefaultOpen={false}
						label="Documentation navigation"
						matchActive
						scrollActiveOnMount
						navigationEvents={ECO_NAVIGATION_EVENTS}
					>
						<RuiSidebarContent aria-label="Documentation navigation">
							<DocsSidebarNav />
						</RuiSidebarContent>
						<RuiSidebarFooter class="docs-layout__footer--drawer">
							<div class="docs-layout__drawer-actions">
								<SiteActions docs={docs} persistId={`${DOCS_SIDEBAR_ID}-theme-toggle`} />
							</div>
						</RuiSidebarFooter>
					</RuiSidebar>
				}
			>
				<RuiSidebarInset>
					<div class="docs-layout__content">
						<div class="docs-layout__bar">
							<DocsBreadcrumb currentPath={currentPath} />
							{markdownTwin ? <CopyForLlm llmUrl={docs.urls.href(markdownTwin)} /> : null}
						</div>
						<article class="docs-layout__article prose">{children}</article>
						<DocsPagination docs={docs} nav={docsNav} currentPath={currentPath} />
					</div>
				</RuiSidebarInset>
				<RuiToc
					class="docs-layout__toc"
					target=".docs-layout__content"
					headingSelector={TOC_HEADING_SELECTOR}
					label="On this page"
					scrollOffset={120}
					navigationEvents={ECO_NAVIGATION_EVENTS}
				/>
			</RuiSidebarProvider>
		</DocsBody>
	);
}
