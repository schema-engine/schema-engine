/**
 * The formatting behind the masked input: a fixed-width pattern read character by character, with no library.
 *
 * @remarks
 * It follows the `masked-input` behaviour that every renderer runs (see `maskedInputBehaviour` in the Schema
 * Engine repository): a slot takes a character that fits it and drops one that does not, a separator is shown as
 * soon as the slot before it is filled and is never part of the unmasked value, and Backspace and Delete remove
 * slot characters only, so one aimed at a separator removes the slot character beside it.
 */

/** One position of a parsed pattern: a slot that takes a character that fits it, or a separator shown as it is. */
export type MaskToken = { separator: string } | { fits: (char: string) => boolean };

/** Extra slot characters of a pattern, each mapped to a regular expression or its source. */
export type MaskDefinitions = Record<string, string | RegExp>;

/** A text edit as the `input` event reports it. */
export interface MaskEdit {
	/** The text in the input after the edit. */
	raw: string;
	/** The caret after the edit. */
	caret: number;
	/** Set for a Backspace or a Delete: its direction and the display before the key. */
	deletion?: { direction: 'backward' | 'forward'; previous: string };
}

/** The display an edit leads to, where its caret goes and the slot characters it holds. */
export interface MaskResult {
	value: string;
	caret: number;
	/** The slot characters, without the separators. */
	unmasked: string;
}

/**
 * The slot test of a `definitions` entry. A `g` or `y` flag is dropped, because `test` on such an expression reads
 * and writes `lastIndex`, so one call would change the next.
 */
function slotTest(definition: string | RegExp): (char: string) => boolean {
	const expression =
		typeof definition === 'string'
			? new RegExp(definition)
			: new RegExp(definition.source, definition.flags.replace(/[gy]/g, ''));
	return (char) => expression.test(char);
}

const BUILT_IN_SLOTS: Partial<Record<string, (char: string) => boolean>> = {
	'0': (char) => /\d/.test(char),
	a: (char) => /\p{L}/u.test(char),
	'*': () => true,
};

/** Parses a pattern: each character is a slot or, after a `\`, a separator. Any other character is a separator. */
export function parseMaskPattern(mask: string, definitions: MaskDefinitions = {}): MaskToken[] {
	const tokens: MaskToken[] = [];
	for (let index = 0; index < mask.length; index += 1) {
		const char = mask[index]!;
		if (char === '\\' && index + 1 < mask.length) {
			index += 1;
			tokens.push({ separator: mask[index]! });
			continue;
		}
		const definition = definitions[char];
		const fits: ((char: string) => boolean) | undefined =
			definition === undefined ? BUILT_IN_SLOTS[char] : slotTest(definition);
		tokens.push(fits ? { fits } : { separator: char });
	}
	return tokens;
}

/**
 * Reads the slot characters out of text the user typed, pasted or edited, which is not yet a display value.
 *
 * @remarks
 * A character goes to the next slot when it fits; separators in the text are consumed where they stand, and one
 * that is not there is skipped. A character no slot takes is dropped, so one inserted in the middle shifts the rest
 * into the next slots instead of ending the read.
 */
function readSlots(raw: string, tokens: MaskToken[]): string {
	let slots = '';
	let next = 0;
	for (let at = 0; at < raw.length && next < tokens.length;) {
		let placed = false;
		for (let index = next; index < tokens.length; index += 1) {
			const token = tokens[index]!;
			if ('fits' in token) {
				if (token.fits(raw[at]!)) {
					slots += raw[at];
					next = index + 1;
					at += 1;
					placed = true;
				}
				break;
			}
			if (raw.startsWith(token.separator, at)) {
				next = index + 1;
				at += token.separator.length;
				placed = true;
				break;
			}
		}
		if (!placed) at += 1;
	}
	return slots;
}

/** The display of slot characters: the separators up to the first empty slot, and nothing for no characters. */
function display(slots: string, tokens: MaskToken[]): string {
	if (!slots) return '';
	let value = '';
	let used = 0;
	for (const token of tokens) {
		if ('separator' in token) {
			value += token.separator;
			continue;
		}
		if (used >= slots.length) break;
		value += slots[used];
		used += 1;
	}
	return value;
}

/** Where each slot character stands in a display value. */
function slotStarts(shown: string, tokens: MaskToken[]): number[] {
	const starts: number[] = [];
	let cursor = 0;
	for (const token of tokens) {
		if ('separator' in token) {
			if (shown.startsWith(token.separator, cursor)) cursor += token.separator.length;
			continue;
		}
		if (cursor < shown.length && token.fits(shown[cursor]!)) {
			starts.push(cursor);
			cursor += 1;
		}
	}
	return starts;
}

/**
 * The caret after `count` slot characters of `shown`: at the end, past the separators it ends with, when that is
 * every slot character, and at the first slot when it is none.
 */
function caretAfter(shown: string, tokens: MaskToken[], count: number): number {
	const starts = slotStarts(shown, tokens);
	if (count <= 0) return starts[0] ?? 0;
	return count >= starts.length ? shown.length : starts[count - 1]! + 1;
}

/**
 * A Delete or Backspace applied to the display as it was before the key, so that only slot characters go: the
 * separators the browser removed stay, and when it removed only separators, the slot character the key was aimed at
 * goes. Returns `undefined` when the edited text is not the previous display minus the deleted range.
 */
function applyDeletion(
	edit: MaskEdit & { deletion: NonNullable<MaskEdit['deletion']> },
	tokens: MaskToken[],
): MaskResult | undefined {
	const { previous, direction } = edit.deletion;
	const removed = previous.length - edit.raw.length;
	if (removed <= 0 || `${previous.slice(0, edit.caret)}${previous.slice(edit.caret + removed)}` !== edit.raw) {
		return undefined;
	}

	const starts = slotStarts(previous, tokens);
	const dropped = new Set(starts.filter((start) => start >= edit.caret && start < edit.caret + removed));
	let before = starts.filter((start) => start < edit.caret).length;
	if (dropped.size === 0) {
		const aimed = direction === 'backward' ? before - 1 : before;
		if (aimed >= 0 && aimed < starts.length) {
			dropped.add(starts[aimed]!);
			before = direction === 'backward' ? aimed : before;
		}
	}

	const slots = readSlots(
		previous
			.split('')
			.filter((_char, index) => !dropped.has(index))
			.join(''),
		tokens,
	);
	const value = display(slots, tokens);
	if (value === previous) {
		return { value, caret: Math.min(Math.max(edit.caret, starts[0] ?? 0), value.length), unmasked: slots };
	}
	return { value, caret: caretAfter(value, tokens, before), unmasked: slots };
}

/**
 * Applies the pattern to an edited input and maps its caret.
 *
 * @remarks
 * The caret goes after the same number of slot characters that stood before it in the edited text, however the
 * display shifts. A Backspace or Delete removes slot characters only.
 */
export function applyMaskEdit(edit: MaskEdit, tokens: MaskToken[]): MaskResult {
	if (edit.deletion) {
		const deleted = applyDeletion({ ...edit, deletion: edit.deletion }, tokens);
		if (deleted) return deleted;
	}

	const slots = readSlots(edit.raw, tokens);
	const value = display(slots, tokens);
	const before = readSlots(edit.raw.slice(0, edit.caret), tokens).length;
	return { value, caret: caretAfter(value, tokens, before), unmasked: slots };
}
