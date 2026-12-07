import { isPlainObject } from '../../lib/is-plain-object.js';

/**
 * Whether a value holds no answer: `undefined`, `null`, `''`, an empty list or an empty plain object.
 *
 * @remarks
 * The `required` rule ({@link isBlank}), the `is_empty` and `is_not_empty` constraint operators, the `relate`
 * assertions and the `async` rule's skip all read it, so `{ field: {} }` is empty for each of them. Only a plain
 * object (an `Object.prototype` or null-prototype record) with no own key counts: a `Date`, a `File` or a class
 * instance is a value whatever keys it has. The submission schema's empty values are another question
 * (`''` and `null`, which any optional leaf may hold whatever its value schema), so it does not read this.
 */
export function isEmpty(value: unknown): boolean {
	return (
		value === undefined ||
		value === null ||
		value === '' ||
		(Array.isArray(value) && value.length === 0) ||
		(isPlainObject(value) && Object.keys(value).length === 0)
	);
}

/**
 * A character that shows no mark of its own: Unicode whitespace (`White_Space`) or a default-ignorable code point
 * (`Default_Ignorable_Code_Point`), such as a zero-width space or joiner, a word joiner, a byte order mark, a soft
 * hyphen, a bidi control, a variation selector or a Hangul filler.
 *
 * @remarks
 * `Default_Ignorable_Code_Point` is Unicode's set of characters a renderer shows nothing for when it does not
 * support them, so it holds the invisible format characters (`Cf`) and more (fillers, variation selectors), but
 * not the `Cf` characters that do show a mark, such as U+0600 ARABIC NUMBER SIGN. `String.prototype.trim` strips
 * whitespace and U+FEFF only, so it alone lets a zero-width space through as content.
 */
const INVISIBLE = /[\p{White_Space}\p{Default_Ignorable_Code_Point}]/u;

/** A character that changes how the visible character before it shows: a variation selector or an emoji tag. */
const PRESENTATION_SELECTOR = /[\p{Variation_Selector}\u{E0020}-\u{E007F}]/u;

/**
 * `text` without the invisible characters at either end: whitespace and default-ignorable code points.
 *
 * @remarks
 * The characters inside the text stay, so a joiner inside an emoji sequence is content. At the end, the variation
 * selectors and emoji tags that follow the last visible character stay too, as they are part of how it shows (the
 * selector of `❤️`, the tags of a subdivision flag); one after an invisible character goes with it.
 */
export function trimInvisible(text: string): string {
	const chars = Array.from(text);
	const start = chars.findIndex((char) => !INVISIBLE.test(char));
	if (start === -1) return '';
	let end = chars.findLastIndex((char) => !INVISIBLE.test(char)) + 1;
	while (end < chars.length && PRESENTATION_SELECTOR.test(chars[end])) end += 1;
	return chars.slice(start, end).join('');
}

/**
 * Whether the `required` rule finds no answer.
 *
 * @remarks Text of only whitespace and invisible characters ({@link trimInvisible} leaves nothing) counts as empty
 * here, and so does `false` when `falseIsUnanswered` says the field's element counts it as no answer, as a native
 * required checkbox is `valueMissing` until it is ticked; for any other element `false` is an answer, such as the no
 * of a yes or no input. Both hold only for `required` and the format rules it lets skip: the `is_empty` constraint
 * operator and relations keep {@link isEmpty}, so `false` is a value there, and the submitted value is never trimmed.
 */
export const isBlank = (value: unknown, falseIsUnanswered = false): boolean =>
	isEmpty(value) ||
	(falseIsUnanswered && value === false) ||
	(typeof value === 'string' && trimInvisible(value) === '');
