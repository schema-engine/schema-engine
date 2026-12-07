/**
 * What a user sees and what the form holds as they type into, paste into and delete from a `masked-input`: the one
 * behaviour spec that every renderer's masked input runs.
 *
 * @remarks
 * Each renderer drives a real input with these cases (`test-utils/masked-input-acceptance.ts`), so the two copies of
 * the logic cannot drift apart. Forms Radiant is built on Radiant UI's masking and the Forms React copy-in has its
 * own small formatter; neither is "like IMask", both pass this table.
 *
 * The rules the cases pin down:
 *
 * - A slot takes a character that fits it (`0` a digit, `a` a letter, `*` any character, a `definitions` key its
 *   regular expression) and drops one that does not. Characters beyond the last slot are dropped.
 * - A separator is any other character of the pattern. It is never part of the unmasked value. It is shown as soon
 *   as the slot before it is filled, so a value can end in a separator (`12-`), and a separator that opens the
 *   pattern is shown once its first slot is filled (`(5`). A typed separator at its generated position adds
 *   nothing: `12/34` typed in full reads like `1234`.
 * - Typed text, a paste and a drop are read the same way, character by character, so a character inserted in the
 *   middle shifts the rest to the next slots instead of ending the read, and a pasted `(555) 123-4567` reads like
 *   `5551234567`.
 * - The value the form holds is the display, or with `unmask` the slot characters without the separators.
 * - The caret follows the slot characters, not the display: after an edit it stands after as many slot characters
 *   as stood before it in the edited text. When that is every slot character it goes to the end, past the
 *   separators the display ends with; when it is none it goes to the first slot.
 *
 * Separator deletion: Backspace and Delete remove slot characters only, never a separator. A key whose browser edit
 * removed only a separator removes the slot character the key was aimed at: Backspace over a separator removes the
 * slot character before it (`12-|` becomes `1`), and Delete before a separator removes the next slot character
 * (`12|-34` becomes `12-4`). Only when there is none, as for Backspace right after a separator that opens the
 * pattern (`(|5`), the display stays and the caret goes to the first slot. A selection removes the slot characters
 * it covers and leaves the separators.
 *
 * A cut removes the slot characters of the selection like Backspace does, and never a separator: selecting `B` in
 * `AB-CD` and cutting it gives `AC-D`.
 *
 * Typing a separator into an empty field leaves it empty.
 *
 * A character outside the Basic Multilingual Plane (an emoji) is one slot character. The cases that need one paste it
 * or start from `defaultValue`, because the keyboard driver types a UTF-16 unit at a time.
 */
export interface MaskedInputBehaviourCase {
	name: string;
	mask: string;
	definitions?: Record<string, string>;
	/** The initial form value, if supplied. */
	defaultValue?: { masked: string; unmasked: string };
	/** What is typed into the empty field to reach the state the action starts from. */
	typed?: string;
	/** The display after `typed`, before the action. */
	from: string;
	/** The selection when the action runs, as a caret or a `[start, end]` range of `from`. Defaults to the end. */
	selection?: number | readonly [number, number];
	/**
	 * `type` and `paste` insert `text` over the selection. `backspace` and `delete` press the key, and do nothing
	 * to an empty selection at the start or the end of the text. `cut` removes the selection like a deletion.
	 * `compose` inserts provisional text and commits it.
	 */
	action: { kind: 'type' | 'paste' | 'compose'; text: string } | { kind: 'backspace' | 'delete' | 'cut' };
	/** The display after the action. */
	shown: string;
	/** The caret after the action. */
	caret: number;
	/** What the form holds with `unmask: true`: the slot characters. With `unmask: false` it holds `shown`. */
	unmasked: string;
}

const CARD = '0000 0000 0000 0000';
const EXPIRY = '00/00';
const POSTCODE = '000-00';
const US_PHONE = '(000) 000-0000';

/** The behaviour of the masked input, as cases every renderer runs. */
export const maskedInputBehaviour: readonly MaskedInputBehaviourCase[] = [
	{
		name: 'keeps generated separators out of the slots after an insertion',
		mask: '**-**',
		typed: 'ABCD',
		from: 'AB-CD',
		selection: 1,
		action: { kind: 'type', text: 'X' },
		shown: 'AX-BC',
		caret: 2,
		unmasked: 'AXBC',
	},
	{
		name: 'keeps all slot characters when Delete selects only a separator',
		mask: EXPIRY,
		typed: '1234',
		from: '12/34',
		selection: [2, 3],
		action: { kind: 'delete' },
		shown: '12/34',
		caret: 2,
		unmasked: '1234',
	},
	{
		name: 'formats and publishes composition only when it ends',
		mask: 'aa-aa',
		from: '',
		action: { kind: 'compose', text: 'ni' },
		shown: 'ni-',
		caret: 3,
		unmasked: 'ni',
	},
	{
		name: 'keeps generated separators out of the slots when a composition ends mid-value',
		mask: '**-**',
		typed: 'ABCD',
		from: 'AB-CD',
		selection: 1,
		action: { kind: 'compose', text: 'X' },
		shown: 'AX-BC',
		caret: 2,
		unmasked: 'AXBC',
	},
	{
		name: 'deletes the next slot after an astral separator',
		mask: '0🟢00',
		typed: '123',
		from: '1🟢23',
		selection: 3,
		action: { kind: 'delete' },
		shown: '1🟢3',
		caret: 1,
		unmasked: '13',
	},
	{
		name: 'reads an astral character pasted into a slot as one slot character',
		mask: '**-**',
		from: '',
		action: { kind: 'paste', text: '😀bc' },
		shown: '😀b-c',
		caret: 5,
		unmasked: '😀bc',
	},
	{
		name: 'shifts the rest by whole characters when an astral character is pasted mid-value',
		mask: '**-**',
		typed: 'ABCD',
		from: 'AB-CD',
		selection: 1,
		action: { kind: 'paste', text: '😀' },
		shown: 'A😀-BC',
		caret: 3,
		unmasked: 'A😀BC',
	},
	{
		name: 'removes a whole astral slot character with Backspace',
		mask: '**-**',
		defaultValue: { masked: 'a😀-bc', unmasked: 'a😀bc' },
		from: 'a😀-bc',
		selection: 3,
		action: { kind: 'backspace' },
		shown: 'ab-c',
		caret: 1,
		unmasked: 'abc',
	},
	{
		name: 'removes a whole astral slot character with Delete',
		mask: '**-**',
		defaultValue: { masked: 'a😀-bc', unmasked: 'a😀bc' },
		from: 'a😀-bc',
		selection: 1,
		action: { kind: 'delete' },
		shown: 'ab-c',
		caret: 1,
		unmasked: 'abc',
	},
	{
		name: 'removes a whole astral slot character when a deletion covers half of it',
		mask: '**-**',
		defaultValue: { masked: 'a😀-bc', unmasked: 'a😀bc' },
		from: 'a😀-bc',
		selection: [2, 3],
		action: { kind: 'backspace' },
		shown: 'ab-c',
		caret: 1,
		unmasked: 'abc',
	},
	{
		name: 'keeps the field empty when a leading separator is typed alone',
		mask: US_PHONE,
		from: '',
		action: { kind: 'type', text: '(' },
		shown: '',
		caret: 0,
		unmasked: '',
	},
	{
		name: 'shows a typed leading separator with the first slot character',
		mask: US_PHONE,
		from: '',
		action: { kind: 'type', text: '(5' },
		shown: '(5',
		caret: 2,
		unmasked: '5',
	},
	{
		name: 'shows a stored slot character equal to the separator',
		mask: '*/*',
		defaultValue: { masked: 'A//', unmasked: 'A/' },
		from: 'A//',
		action: { kind: 'type', text: '' },
		shown: 'A//',
		caret: 3,
		unmasked: 'A/',
	},
	{
		name: 'types a card number and groups it',
		mask: CARD,
		typed: '4242424242424242',
		from: '4242 4242 4242 4242',
		action: { kind: 'type', text: '' },
		shown: '4242 4242 4242 4242',
		caret: 19,
		unmasked: '4242424242424242',
	},
	{
		name: 'shows nothing for an empty field',
		mask: EXPIRY,
		from: '',
		action: { kind: 'type', text: '' },
		shown: '',
		caret: 0,
		unmasked: '',
	},
	{
		name: 'keeps the first digit',
		mask: EXPIRY,
		from: '',
		action: { kind: 'type', text: '1' },
		shown: '1',
		caret: 1,
		unmasked: '1',
	},
	{
		name: 'shows a separator once the slot before it is filled',
		mask: EXPIRY,
		from: '',
		action: { kind: 'type', text: '12' },
		shown: '12/',
		caret: 3,
		unmasked: '12',
	},
	{
		name: 'shows a leading separator once the first slot is filled',
		mask: US_PHONE,
		from: '',
		action: { kind: 'type', text: '5' },
		shown: '(5',
		caret: 2,
		unmasked: '5',
	},
	{
		name: 'groups a typed number through every separator',
		mask: US_PHONE,
		from: '',
		action: { kind: 'type', text: '5551234567' },
		shown: '(555) 123-4567',
		caret: 14,
		unmasked: '5551234567',
	},
	{
		name: 'reads a typed separator like the one it shows',
		mask: EXPIRY,
		from: '',
		action: { kind: 'type', text: '12/34' },
		shown: '12/34',
		caret: 5,
		unmasked: '1234',
	},
	{
		name: 'drops a character the slot does not take',
		mask: 'aa00',
		from: '',
		action: { kind: 'type', text: 'e1s2' },
		shown: 'es2',
		caret: 3,
		unmasked: 'es2',
	},
	{
		name: 'takes any character in a star slot',
		mask: '***-**',
		from: '',
		action: { kind: 'type', text: 'a-1b2' },
		shown: 'a-1-b2',
		caret: 6,
		unmasked: 'a-1b2',
	},
	{
		name: 'takes the slot characters a definition adds',
		mask: 'XX-00',
		definitions: { X: '[A-F]' },
		from: '',
		action: { kind: 'type', text: 'G1A2B34' },
		shown: 'AB-34',
		caret: 5,
		unmasked: 'AB34',
	},
	{
		name: 'reads a definition as a Unicode-mode regular expression',
		mask: 'A-00',
		definitions: { A: '\\p{Lu}' },
		from: '',
		action: { kind: 'type', text: 'a1Ä12' },
		shown: 'Ä-12',
		caret: 4,
		unmasked: 'Ä12',
	},
	{
		name: 'drops what overflows the last slot',
		mask: EXPIRY,
		from: '',
		action: { kind: 'type', text: '123456' },
		shown: '12/34',
		caret: 5,
		unmasked: '1234',
	},
	{
		name: 'shows an escaped character as a separator',
		mask: '\\00 00',
		from: '',
		action: { kind: 'type', text: '12' },
		shown: '01 2',
		caret: 4,
		unmasked: '12',
	},
	{
		name: 'keeps every digit and the caret when one is typed in the middle',
		mask: US_PHONE,
		typed: '5551234567',
		from: '(555) 123-4567',
		selection: 3,
		action: { kind: 'type', text: '9' },
		shown: '(559) 512-3456',
		caret: 4,
		unmasked: '5595123456',
	},
	{
		name: 'types at the start and shifts the rest',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: 0,
		action: { kind: 'type', text: '9' },
		shown: '912-34',
		caret: 1,
		unmasked: '91234',
	},
	{
		name: 'replaces a selection with what is typed',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: [0, 6],
		action: { kind: 'type', text: '9' },
		shown: '9',
		caret: 1,
		unmasked: '9',
	},
	{
		name: 'pastes digits into an empty field',
		mask: CARD,
		from: '',
		action: { kind: 'paste', text: '4242424242424242' },
		shown: '4242 4242 4242 4242',
		caret: 19,
		unmasked: '4242424242424242',
	},
	{
		name: 'pastes a formatted number',
		mask: US_PHONE,
		from: '',
		action: { kind: 'paste', text: '(555) 123-4567' },
		shown: '(555) 123-4567',
		caret: 14,
		unmasked: '5551234567',
	},
	{
		name: 'pastes text with a different separator and what the slots do not take',
		mask: POSTCODE,
		from: '',
		action: { kind: 'paste', text: 'ab12 34x5' },
		shown: '123-45',
		caret: 6,
		unmasked: '12345',
	},
	{
		name: 'pastes only what does not fit as nothing',
		mask: EXPIRY,
		from: '',
		action: { kind: 'paste', text: 'abc' },
		shown: '',
		caret: 0,
		unmasked: '',
	},
	{
		name: 'pastes into the middle and keeps the caret after the pasted text',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: 1,
		action: { kind: 'paste', text: '99' },
		shown: '199-23',
		caret: 3,
		unmasked: '19923',
	},
	{
		name: 'pastes over a selection',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: [0, 6],
		action: { kind: 'paste', text: '98765' },
		shown: '987-65',
		caret: 6,
		unmasked: '98765',
	},
	{
		name: 'Backspace removes the last slot character',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		action: { kind: 'backspace' },
		shown: '123-4',
		caret: 5,
		unmasked: '1234',
	},
	{
		name: 'Backspace over a trailing separator removes the slot character before it',
		mask: EXPIRY,
		typed: '12',
		from: '12/',
		action: { kind: 'backspace' },
		shown: '1',
		caret: 1,
		unmasked: '1',
	},
	{
		name: 'Backspace over a separator in the middle removes the slot character before it',
		mask: US_PHONE,
		typed: '5551234567',
		from: '(555) 123-4567',
		selection: 6,
		action: { kind: 'backspace' },
		shown: '(551) 234-567',
		caret: 3,
		unmasked: '551234567',
	},
	{
		name: 'Backspace puts the caret after the slot characters before it, ahead of the separator',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: 5,
		action: { kind: 'backspace' },
		shown: '123-5',
		caret: 3,
		unmasked: '1235',
	},
	{
		name: 'Backspace on the first slot after a leading separator keeps the display and the caret on the slot',
		mask: US_PHONE,
		typed: '5',
		from: '(5',
		selection: 1,
		action: { kind: 'backspace' },
		shown: '(5',
		caret: 1,
		unmasked: '5',
	},
	{
		name: 'Backspace empties the field and shows no leading separator',
		mask: US_PHONE,
		typed: '5',
		from: '(5',
		action: { kind: 'backspace' },
		shown: '',
		caret: 0,
		unmasked: '',
	},
	{
		name: 'Backspace at the start does nothing',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: 0,
		action: { kind: 'backspace' },
		shown: '123-45',
		caret: 0,
		unmasked: '12345',
	},
	{
		name: 'Backspace in an empty field does nothing',
		mask: POSTCODE,
		from: '',
		action: { kind: 'backspace' },
		shown: '',
		caret: 0,
		unmasked: '',
	},
	{
		name: 'Backspace removes the slot characters a selection covers and keeps the separators',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: [1, 5],
		action: { kind: 'backspace' },
		shown: '15',
		caret: 1,
		unmasked: '15',
	},
	{
		name: 'Cut removes the slot characters a selection covers and shifts the rest',
		mask: '**-**',
		typed: 'ABCD',
		from: 'AB-CD',
		selection: [1, 2],
		action: { kind: 'cut' },
		shown: 'AC-D',
		caret: 1,
		unmasked: 'ACD',
	},
	{
		name: 'Cut of only a separator keeps every slot character',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: [3, 4],
		action: { kind: 'cut' },
		shown: '123-45',
		caret: 3,
		unmasked: '12345',
	},
	{
		name: 'Backspace on a selection of everything empties the field',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: [0, 6],
		action: { kind: 'backspace' },
		shown: '',
		caret: 0,
		unmasked: '',
	},
	{
		name: 'Delete removes the slot character after the caret',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: 1,
		action: { kind: 'delete' },
		shown: '134-5',
		caret: 1,
		unmasked: '1345',
	},
	{
		name: 'Delete at the start removes the first slot character',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: 0,
		action: { kind: 'delete' },
		shown: '234-5',
		caret: 0,
		unmasked: '2345',
	},
	{
		name: 'Delete before a separator removes the next slot character',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		selection: 3,
		action: { kind: 'delete' },
		shown: '123-5',
		caret: 3,
		unmasked: '1235',
	},
	{
		name: 'Delete before a leading separator removes the first slot character',
		mask: US_PHONE,
		typed: '5',
		from: '(5',
		selection: 0,
		action: { kind: 'delete' },
		shown: '',
		caret: 0,
		unmasked: '',
	},
	{
		name: 'Delete at the end does nothing',
		mask: POSTCODE,
		typed: '12345',
		from: '123-45',
		action: { kind: 'delete' },
		shown: '123-45',
		caret: 6,
		unmasked: '12345',
	},
	{
		name: 'Backspace drops what a definition no longer takes once the slots shift',
		mask: 'XX-00',
		definitions: { X: '[A-F]' },
		typed: 'AB34',
		from: 'AB-34',
		selection: 1,
		action: { kind: 'backspace' },
		shown: 'B',
		caret: 0,
		unmasked: 'B',
	},
];
