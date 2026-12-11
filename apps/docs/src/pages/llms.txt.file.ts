import { llmsTxtFile } from '@ecopages/docs-kit/files';
import { entries } from 'ecopages:content/docs';
import { docs } from '@/docs.config';

/**
 * @remarks
 * A page marked `status: experimental` is listed with `(experimental)` after its title.
 */
export default llmsTxtFile(
	docs,
	entries.map((entry) =>
		entry.status === 'experimental' ? { ...entry, title: `${entry.title} (experimental)` } : entry,
	),
);
