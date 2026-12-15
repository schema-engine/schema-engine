import type { JsxRenderable } from '@ecopages/jsx';
import type { DocsCrumb } from '@ecopages/docs-kit/components';
import type { DocsPageLayoutOptions } from '@ecopages/docs-kit/page';
import { RuiChip } from '@ecopages/radiant-ui/chip';
import { Logo } from '@/components/logo/logo';
import { schemaEngineVersion } from '@/generated/schema-engine-version';

/** The Schema Engine version beside the header's brand, from wide screens up. */
export const VersionChip = (): JsxRenderable => (
	<RuiChip variant="default" class="max-md:hidden">
		{schemaEngineVersion}
	</RuiChip>
);

/** The crumb every breadcrumb trail of the site starts with. */
export const HOME_CRUMB: DocsCrumb = { label: 'Home', href: '/' };

/** What every layout of the site adds to the kit's: the logo, the version chip and the home crumb. */
export const siteLayout = {
	home: HOME_CRUMB,
	slots: { logo: () => <Logo />, afterBrand: () => <VersionChip /> },
} satisfies DocsPageLayoutOptions;
