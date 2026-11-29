const RESERVED = ['\\', '[', ']', '{', '}'];

/**
 * What is wrong with a `masked-input` pattern, in words that name the character, or `undefined` when the pattern
 * is a fixed-width mask.
 *
 * @remarks
 * A pattern holds the slots `0`, `a`, `*` and each key of `definitions`, `\x` for the literal `x`, and plain
 * separators: any other character, never part of the unmasked value. `{` `}` `[` `]` are rejected unless escaped,
 * so a pattern written for another mask library (`+{7}` fixed text, `[...]` optional sections) fails instead of
 * meaning something else in a renderer. It checks the pattern and masks nothing.
 */
export function maskPatternProblem(mask: string): string | undefined {
	for (let index = 0; index < mask.length; index += 1) {
		const char = mask[index]!;

		if (char === '\\') {
			if (index === mask.length - 1) return 'ends with "\\", which escapes nothing';
			index += 1;
			continue;
		}
		if (RESERVED.includes(char)) {
			return `has "${char}", which a fixed-width mask does not use: fixed text and optional sections are not supported, so escape it with "\\${char}" to show it as a separator`;
		}
	}

	return undefined;
}

/** What is wrong with one `definitions` entry of a `masked-input`, or `undefined`. */
export function maskDefinitionProblem(key: string, source: string): string | undefined {
	if (Array.from(key).length !== 1) return `definition "${key}" is not a single character`;
	if (RESERVED.includes(key)) return `definition "${key}" is a character the pattern grammar reserves`;
	try {
		new RegExp(source);
	} catch {
		return `definition "${key}" is not a regular expression`;
	}
	return undefined;
}
