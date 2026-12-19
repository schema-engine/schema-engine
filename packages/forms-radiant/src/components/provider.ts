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
