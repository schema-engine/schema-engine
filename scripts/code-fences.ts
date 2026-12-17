export interface CodeFence {
	/** The language that follows the opening backticks, such as `ts`; empty when there is none. */
	readonly lang: string;
	/** What follows the language on the opening fence, such as `title="theme.ts"`. */
	readonly meta: string;
	readonly code: string;
	/** The line of the first line of code, from 1. */
	readonly line: number;
}

/** The languages of a fence that holds code a bundler or the compiler reads. */
export const SCRIPT_LANGUAGES = new Set(['ts', 'tsx', 'typescript', 'js', 'jsx', 'javascript']);

/**
 * The fenced code blocks of a Markdown or MDX page.
 *
 * @remarks
 * A fence opens on a line that starts with three backticks and closes on the next line that does. The docs tests
 * read pages with their own parser, which also tracks headings; this one is for the checks that run before the docs
 * package is built and must not depend on its test helpers.
 */
export function codeFences(markdown: string): CodeFence[] {
	const fences: CodeFence[] = [];
	let open: { lang: string; meta: string; line: number; lines: string[] } | undefined;
	for (const [index, text] of markdown.split('\n').entries()) {
		if (open) {
			if (text.startsWith('```')) {
				fences.push({ lang: open.lang, meta: open.meta, code: open.lines.join('\n'), line: open.line });
				open = undefined;
			} else open.lines.push(text);
			continue;
		}
		const match = /^```(\w*)\s*(.*)$/.exec(text);
		if (match) open = { lang: match[1] ?? '', meta: match[2] ?? '', line: index + 2, lines: [] };
	}
	return fences;
}
