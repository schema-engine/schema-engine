import type { DocsFrontmatter as KitDocsFrontmatter } from '@ecopages/docs-kit/config';
import * as z from 'zod/mini';

/**
 * The frontmatter fields the docs add to the kit's.
 *
 * @remarks
 * The kit reads `title`, `description`, `order`, `llms`, `search` and `badge`. The site requires `description` on
 * every page.
 */
export const docsExtraFrontmatterSchema = z.object({
	description: z.string(),
});

/** The frontmatter of a docs page: the kit's fields and the site's. */
export type DocsFrontmatter = KitDocsFrontmatter & z.infer<typeof docsExtraFrontmatterSchema>;
