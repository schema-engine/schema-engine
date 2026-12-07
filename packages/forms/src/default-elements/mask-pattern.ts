import type { MaskDefinitionReason, MaskPatternProblemParams } from '../lib/validate-form/issues.js';

const RESERVED = ['\\', '[', ']', '{', '}'];
const BUILT_IN_SLOTS = ['0', 'a', '*'];
const LINE_BREAKS = ['\n', '\r'];

/**
 * What is wrong with a `masked-input` pattern, in words that name the character, or `undefined` when the pattern
 * is a fixed-width mask.
 *
 * @remarks
 * A pattern holds the slots `0`, `a`, `*` and each key of `definitions`, `\x` for the literal `x`, and plain
 * separators: any other character, never part of the unmasked value. A line feed or carriage return is rejected,
 * escaped or not: a single-line input strips it from its value, so a renderer would show less than the pattern says.
 * `{` `}` `[` `]` are rejected unless escaped,
 * so a pattern written for another mask library (`+{7}` fixed text, `[...]` optional sections) fails instead of
 * meaning something else in a renderer. It checks the pattern and masks nothing.
 *
 * A mask whose only would-be slots are `definitions` keys that `maskDefinitionProblem` rejects (an astral key) is
 * not reported as slotless: the rejected key is the root cause and is reported on its own entry.
 */
export function maskPatternProblem(
	mask: string,
	definitions: Record<string, string>,
): (MaskPatternProblemParams & { message: string }) | undefined {
	const characters = Array.from(mask);
	if (characters.some((char) => LINE_BREAKS.includes(char))) {
		return {
			reason: 'line-break',
			message: 'has a line break, which a single-line input cannot hold, so it cannot be a separator',
		};
	}
	let hasSlot = false;
	let hasRejectedSlot = false;
	for (let index = 0; index < characters.length; index += 1) {
		const char = characters[index]!;

		if (char === '\\') {
			if (index === characters.length - 1) {
				return { reason: 'trailing-escape', message: 'ends with "\\", which escapes nothing' };
			}
			index += 1;
			continue;
		}
		if (RESERVED.includes(char)) {
			return {
				reason: 'reserved-character',
				character: char,
				message: `has "${char}", which a fixed-width mask does not use: fixed text and optional sections are not supported, so escape it with "\\${char}" to show it as a separator`,
			};
		}
		hasSlot ||= BUILT_IN_SLOTS.includes(char) || (char.length === 1 && Object.hasOwn(definitions, char));
		hasRejectedSlot ||= char.length !== 1 && Object.hasOwn(definitions, char);
	}

	return hasSlot || hasRejectedSlot ? undefined : { reason: 'no-slot', message: 'must contain at least one slot' };
}

/**
 * The slot test of a `definitions` source.
 *
 * @remarks
 * It compiles in Unicode mode, as the built-in `a` slot does, so `\p{Lu}` is a Unicode property and not the text
 * `p{Lu}`. Unicode mode is stricter: a source such as `\-` outside a class is a syntax error, and it throws.
 */
function definitionTest(source: string): RegExp {
	return new RegExp(source, 'u');
}

/**
 * What is wrong with one `definitions` entry of a `masked-input`, or `undefined`.
 *
 * @remarks A source must compile as a Unicode-mode regular expression, the way {@link fitsMask} reads it.
 */
export function maskDefinitionProblem(
	key: string,
	source: string,
): { reason: MaskDefinitionReason; message: string } | undefined {
	if (Array.from(key).length !== 1) {
		return { reason: 'not-one-character', message: `definition "${key}" is not a single character` };
	}
	if (key.length !== 1) {
		return { reason: 'astral', message: `definition "${key}" must be a character in the Basic Multilingual Plane` };
	}
	if (RESERVED.includes(key)) {
		return { reason: 'reserved', message: `definition "${key}" is a character the pattern grammar reserves` };
	}
	try {
		definitionTest(source);
	} catch {
		return {
			reason: 'not-regex',
			message: `definition "${key}" is not a regular expression in Unicode mode (the u flag)`,
		};
	}
	return undefined;
}

const BUILT_IN_SLOT_TESTS: Readonly<Record<string, RegExp>> = { '0': /\d/, a: /\p{L}/u, '*': /[^]/u };

/**
 * Whether a `masked-input` value is complete: every slot of `mask` holds a character that fits it, and, unless
 * `unmask`, every separator stands in its place.
 *
 * @remarks
 * The value is what the control writes: the display, or with `unmask` the slot characters alone. `0` is a digit, `a` a
 * letter, `*` any character and a `definitions` key its regular expression, read in Unicode mode, as the masked input reads them. Characters
 * are counted whole, so an astral character fills one slot.
 */
export function fitsMask(
	value: string,
	{
		mask,
		definitions = {},
		unmask = false,
	}: { mask: string; definitions?: Record<string, string>; unmask?: boolean },
): boolean {
	const pattern: (string | RegExp)[] = [];
	const characters = Array.from(mask);
	for (let index = 0; index < characters.length; index += 1) {
		const char = characters[index]!;
		if (char === '\\' && index + 1 < characters.length) {
			index += 1;
			pattern.push(characters[index]!);
			continue;
		}
		const source = char.length === 1 && Object.hasOwn(definitions, char) ? definitions[char] : undefined;
		pattern.push(source === undefined ? (BUILT_IN_SLOT_TESTS[char] ?? char) : definitionTest(source));
	}
	const expected = unmask ? pattern.filter((token) => token instanceof RegExp) : pattern;
	const given = Array.from(value);
	return (
		given.length === expected.length &&
		expected.every((token, index) => (token instanceof RegExp ? token.test(given[index]!) : token === given[index]))
	);
}
