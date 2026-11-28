const BUILT_IN_SLOTS = ['0', 'a', '*'];
const BACKTICK = '`';
const NOT_FIXED_TEXT = ['\\', '[', ']', '{', '}', BACKTICK];

/**
 * What is wrong with a `masked-input` pattern, in words that name the construct, or `undefined` when it stays
 * inside the grammar every renderer implements the same way.
 *
 * @remarks
 * The grammar is the part of IMask's pattern syntax that Radiant UI's masking reads identically: the slots `0`, `a`
 * and `*` and each key of `definitions`, `\x` for the literal `x`, `{text}` of fixed text that is part of the
 * unmasked value, non-nested `[...]` for an optional section, and any other character as a literal. It checks the
 * pattern and masks nothing. IMask reads a slot character inside braces as a slot, treats `[` and `]` as a toggle
 * and a backtick as a stop character, so a pattern using them would mean something else in each renderer.
 */
export function maskPatternProblem(mask: string, definitionKeys: readonly string[] = []): string | undefined {
	const slots = new Set([...BUILT_IN_SLOTS, ...definitionKeys]);
	let optionalFrom: number | undefined;

	for (let index = 0; index < mask.length; index += 1) {
		const char = mask[index]!;

		if (char === '\\') {
			if (index === mask.length - 1) return 'a trailing "\\" escapes nothing';
			index += 1;
			continue;
		}
		if (char === BACKTICK) return 'a backtick (`) is a stop character in IMask and plain text in Radiant UI';

		if (char === '{') {
			if (optionalFrom !== undefined) return 'braces ("{") inside an optional section ("[...]")';
			const close = mask.indexOf('}', index + 1);
			if (close < 0) return 'an unclosed "{": fixed text needs a closing "}"';
			for (const inner of mask.slice(index + 1, close)) {
				if (slots.has(inner))
					return `slot character "${inner}" inside braces: fixed text holds literal characters only`;
				if (NOT_FIXED_TEXT.includes(inner))
					return `"${inner}" inside braces: fixed text holds literal characters only`;
			}
			index = close;
			continue;
		}
		if (char === '}') return 'a stray "}" with no opening "{"';

		if (char === '[') {
			if (optionalFrom !== undefined) return 'a nested optional section ("[" inside "[...]")';
			optionalFrom = index;
			continue;
		}
		if (char === ']') {
			if (optionalFrom === undefined) return 'a stray "]" with no opening "["';
			optionalFrom = undefined;
		}
	}

	return optionalFrom === undefined ? undefined : 'an unclosed "[": an optional section needs a closing "]"';
}

/** What is wrong with one `definitions` entry of a `masked-input`, or `undefined`. */
export function maskDefinitionProblem(key: string, source: string): string | undefined {
	if (Array.from(key).length !== 1) return `definition "${key}" is not a single character`;
	if (NOT_FIXED_TEXT.includes(key)) return `definition "${key}" is a character the pattern grammar reserves`;
	try {
		new RegExp(source);
	} catch {
		return `definition "${key}" is not a regular expression`;
	}
	return undefined;
}
