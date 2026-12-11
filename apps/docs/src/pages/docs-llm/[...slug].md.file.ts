import { markdownTwinFile } from '@ecopages/docs-kit/files';
import { entries } from 'ecopages:content/docs';
import { docs } from '@/docs.config';

/**
 * Each page's Markdown twin at `/docs-llm/<section>/<page>.md`, the URL earlier versions of the site advertised, so
 * links to it keep working. The twin's own URL, `/docs/<section>/<page>.md`, is the one the head and `llms.txt` list.
 */
export default markdownTwinFile(docs, entries);
