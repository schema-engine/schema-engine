import { createContext } from '@ecopages/radiant/context';
import type { FormIssueFormatter } from '@schema-engine/forms/state-container';
import type { FormEngineRuntime as CoreFormEngine } from '@schema-engine/forms';

/**
 * The text the renderer's parts show or announce that no form config holds, for the application's language.
 *
 * @remarks Each key is optional, and a part keeps its default, in English, for a key that is absent.
 */
export interface FormMessages {
	/** The hidden text that says a required checkbox group is required. */
	required?: string;
	/** Names the chip list of a multiple select or combobox. */
	selectedOptions?: string;
	/** The button that clears a select or combobox. */
	clearSelection?: string;
	/** The button that opens a select. */
	showOptions?: string;
	/** The button that opens a combobox. */
	showSuggestions?: string;
	/** Names each slot of a one-time code: `{index}` is the slot's position and `{count}` the number of slots. */
	otpCharacter?: string;
	/** The button that steps a number input up. */
	increment?: string;
	/** The button that steps a number input down. */
	decrement?: string;
	/** What a combobox shows when its query matches no option. */
	noResults?: string;
	/** The title of a drop zone that takes one file. */
	dropZoneTitle?: string;
	/** The title of a drop zone that takes several files. */
	dropZoneTitleMultiple?: string;
	/** The prompt of an empty drop zone. */
	dropZoneUpload?: string;
	/** The prompt of a drop zone that holds files. */
	dropZoneReplace?: string;
	/** The file types a drop zone accepts: `{types}` is their list. */
	dropZoneAccepts?: string;
	/** A drop zone's smallest and largest file size: `{min}` and `{max}`. */
	dropZoneSizeBetween?: string;
	/** A drop zone's smallest file size, `{min}`, when it sets no largest. */
	dropZoneSizeMin?: string;
	/** A drop zone's largest file size, `{max}`, when it sets no smallest. */
	dropZoneSizeMax?: string;
	/** The files a drop zone holds past those it names: `{files}` lists those and `{count}` counts the rest. */
	dropZoneMoreFiles?: string;
	/** A file size under 1024 bytes: `{size}` is the number. */
	byteSize?: string;
	/** A file size in units of 1024 bytes: `{size}` is the number. */
	kilobyteSize?: string;
	/** A file size in units of 1024 kilobytes: `{size}` is the number. */
	megabyteSize?: string;
	/** A file size in units of 1024 megabytes: `{size}` is the number. */
	gigabyteSize?: string;
	/** A file size in units of 1024 gigabytes: `{size}` is the number. */
	terabyteSize?: string;
	/** The language tag the lists and numbers inside these messages are written in. `'en'` for a key that is absent. */
	locale?: string;
}

export interface FormEngineContextValue {
	/** Absent until the renderer has an engine to publish. */
	engine?: CoreFormEngine;
	/** The renderer's own issue formatter, which a form below it uses over the engine's. */
	formatIssue?: FormIssueFormatter;
	/** The renderer's `messages`. */
	messages?: FormMessages;
}

export const formEngineContext = createContext<FormEngineContextValue>(Symbol.for('se-form-engine-context'));
