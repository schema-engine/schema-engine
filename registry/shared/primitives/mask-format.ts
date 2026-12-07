/**
 * The formatting behind the masked input: a fixed-width pattern read character by character, with no library.
 *
 * @remarks
 * It follows the `masked-input` behaviour that every renderer runs (see `maskedInputBehaviour` in the Schema
 * Engine repository). A separator appears as soon as the slot before it is filled. In an edit, existing
 * separators stay separate from the slot characters.
 */

/** One position of a parsed pattern: a slot that takes a character that fits it, or a separator shown as it is. */
export type MaskToken = { separator: string } | { fits: (char: string) => boolean };

/** Extra slot characters of a pattern, each mapped to a regular expression or its source. */
export type MaskDefinitions = Record<string, string | RegExp>;

/** The input value and its DOM selection before the browser applies the edit. */
export interface MaskSelection {
	value: string;
	start: number;
	end: number;
}

/** A text edit as the `input` event reports it. */
export interface MaskEdit {
	/** The text in the input after the edit. */
	raw: string;
	/** The caret after the edit. */
	caret: number;
	before?: MaskSelection;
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
 * The slot test of a `definitions` entry.
 *
 * @remarks
 * A source compiles in Unicode mode, as the `masked-input` contract checks it and the built-in `a` slot reads, so
 * `\p{Lu}` is a Unicode property. A `RegExp` keeps its own flags, since adding `u` could make it throw or match
 * differently from what its author wrote. A `g` or `y` flag is dropped, because `test` on such an expression reads
 * and writes `lastIndex`, so one call would change the next.
 */
function slotTest(definition: string | RegExp): (char: string) => boolean {
	const expression =
		typeof definition === 'string'
			? new RegExp(definition, 'u')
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
	const characters = Array.from(mask);
	const tokens: MaskToken[] = [];
	for (let index = 0; index < characters.length; index += 1) {
		const char = characters[index]!;
		if (char === '\\' && index + 1 < characters.length) {
			index += 1;
			tokens.push({ separator: characters[index]! });
			continue;
		}
		const definition = char.length === 1 ? definitions[char] : undefined;
		const fits = definition === undefined ? BUILT_IN_SLOTS[char] : slotTest(definition);
		tokens.push(fits ? { fits } : { separator: char });
	}
	return tokens;
}

/**
 * Reads characters into slots, skipping what the next slot cannot take.
 *
 * @remarks `slotTextFrom` marks the known slot characters at the end of the text. These can equal a separator
 * and must still be read as slot data.
 */
function readSlots(raw: string, tokens: MaskToken[], slotTextFrom = raw.length): string[] {
	const slots: string[] = [];
	let next = 0;
	let at = 0;
	for (const char of raw) {
		for (let index = next; index < tokens.length; index += 1) {
			const token = tokens[index]!;
			if ('fits' in token) {
				if (token.fits(char)) {
					slots.push(char);
					next = index + 1;
				}
				break;
			}
			if (at < slotTextFrom && char === token.separator) {
				next = index + 1;
				break;
			}
		}
		at += char.length;
		if (next === tokens.length) break;
	}
	return slots;
}

/** The display of slot characters: the separators up to the first empty slot, and nothing for no characters. */
function display(slots: string[], tokens: MaskToken[]): string {
	if (slots.length === 0) return '';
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

/** Where each slot character stands in a display value, measured in DOM offsets. */
function slotRanges(shown: string, tokens: MaskToken[]): { start: number; end: number }[] {
	const ranges: { start: number; end: number }[] = [];
	let cursor = 0;
	for (const token of tokens) {
		if (cursor >= shown.length) break;
		if ('separator' in token) {
			if (shown.startsWith(token.separator, cursor)) cursor += token.separator.length;
			continue;
		}
		const char = String.fromCodePoint(shown.codePointAt(cursor)!);
		if (token.fits(char)) {
			ranges.push({ start: cursor, end: cursor + char.length });
			cursor += char.length;
		}
	}
	return ranges;
}

/** Maps the caret past the separators at the end of a value or to the first editable position at its start. */
function formatSlots(slots: string[], tokens: MaskToken[], before: number): MaskResult {
	const value = display(slots, tokens);
	const ranges = slotRanges(value, tokens);
	const caret =
		before <= 0 ? (ranges[0]?.start ?? 0) : before >= ranges.length ? value.length : ranges[before - 1]!.end;
	return { value, caret, unmasked: slots.join('') };
}

export function formatUnmaskedValue(unmasked: string, tokens: MaskToken[]): MaskResult {
	const slots = readSlots(unmasked, tokens, 0);
	return formatSlots(slots, tokens, slots.length);
}

/**
 * Uses the previous selection to separate the newly inserted text from the unchanged display, so existing
 * separators cannot be reinterpreted as slot characters when content shifts.
 */
function applyReplacement(edit: MaskEdit, tokens: MaskToken[]): MaskResult | undefined {
	if (!edit.before) return undefined;
	const { value: previous, start, end } = edit.before;
	const suffix = previous.slice(end);
	const insertedEnd = edit.raw.length - suffix.length;
	if (insertedEnd <= start || !edit.raw.startsWith(previous.slice(0, start)) || !edit.raw.endsWith(suffix)) {
		return undefined;
	}

	const retained = slotRanges(previous, tokens)
		.filter((slot) => slot.start >= end)
		.map((slot) => previous.slice(slot.start, slot.end))
		.join('');
	const head = edit.raw.slice(0, insertedEnd);
	const slots = readSlots(`${head}${retained}`, tokens, insertedEnd);
	const before = readSlots(edit.raw.slice(0, Math.min(edit.caret, insertedEnd)), tokens).length;
	return formatSlots(slots, tokens, before);
}

/**
 * Only a collapsed Backspace or Delete aimed at a separator falls through to its adjoining slot. A selection
 * deletes exactly the slots it covers.
 */
function applyDeletion(
	edit: MaskEdit & { deletion: NonNullable<MaskEdit['deletion']> },
	tokens: MaskToken[],
): MaskResult | undefined {
	const { previous, direction } = edit.deletion;
	const removed = previous.length - edit.raw.length;
	const start = edit.caret;
	const end = start + removed;
	if (removed <= 0 || `${previous.slice(0, start)}${previous.slice(end)}` !== edit.raw) return undefined;

	const ranges = slotRanges(previous, tokens);
	const dropped = new Set(ranges.filter((slot) => slot.start < end && slot.end > start));
	let before = ranges.filter((slot) => slot.end <= start).length;
	const selected = edit.before?.value === previous && edit.before.start !== edit.before.end;
	if (dropped.size === 0 && !selected) {
		const aimed = direction === 'backward' ? before - 1 : before;
		const slot = ranges[aimed];
		if (slot) {
			dropped.add(slot);
			if (direction === 'backward') before = aimed;
		}
	}

	const kept = ranges.filter((slot) => !dropped.has(slot)).map((slot) => previous.slice(slot.start, slot.end));
	const result = formatSlots(readSlots(kept.join(''), tokens, 0), tokens, before);
	if (dropped.size === 0) {
		result.caret = Math.min(Math.max(start, ranges[0]?.start ?? 0), result.value.length);
	}
	return result;
}

/** Applies the pattern to an edited input and maps its caret by the number of filled slots. */
export function applyMaskEdit(edit: MaskEdit, tokens: MaskToken[]): MaskResult {
	const result = edit.deletion
		? applyDeletion({ ...edit, deletion: edit.deletion }, tokens)
		: applyReplacement(edit, tokens);
	if (result) return result;

	return formatSlots(readSlots(edit.raw, tokens), tokens, readSlots(edit.raw.slice(0, edit.caret), tokens).length);
}
