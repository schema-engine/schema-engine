import type { DocsFrontmatter as KitDocsFrontmatter } from '@ecopages/docs-kit/config';
import * as z from 'zod/mini';

/**
 * The frontmatter fields the docs add to the kit's.
 *
 * @remarks
 * The kit reads `title`, `description`, `order`, `llms` and `search`. The site requires `description` on every page,
 * and adds `status`.
 */
export const docsExtraFrontmatterSchema = z.object({
	description: z.string(),
	/** Marks a page about an API that may still change. It adds a flask badge to the sidebar and the page and a note in `llms.txt`. */
	status: z.optional(z.literal('experimental')),
});

/** The frontmatter of a docs page: the kit's fields and the site's. */
export type DocsFrontmatter = KitDocsFrontmatter & z.infer<typeof docsExtraFrontmatterSchema>;
