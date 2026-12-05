import { FormRenderer } from '@schema-engine/forms-radiant';
import type { FormConfig, FormFetch } from '@schema-engine/forms';
import { draftForm } from './draft-config';
import { profileForm } from './field-config';
import { logFetch, logTriggerAction, type Log } from './log.helper';
import { createLiveSaveEngine } from './live-save-engine';
import { signupForm } from './step-config';

/** The forms of the example, by the name the page gives them. */
export type LiveSaveFormName = 'draft' | 'profile' | 'signup';

const FORMS: Record<LiveSaveFormName, { config: FormConfig; traced: readonly string[] }> = {
	draft: { config: draftForm, traced: ['form_change'] },
	profile: { config: profileForm, traced: ['field_commit'] },
	signup: {
		config: signupForm,
		traced: ['step_leave', 'step_change', 'form_submit_start', 'form_unmount'],
	},
};

export const isLiveSaveFormName = (name: string): name is LiveSaveFormName => Object.hasOwn(FORMS, name);

/**
 * One form of the example as the page shows it: the recipe's engine and config, with the demo's instrumentation laid
 * over them and nothing changed in them.
 *
 * @remarks
 * The engine sends through a `fetch` that writes every request to `log`, and gets the `log_trigger` action; the config
 * gets one more entry, `trace`, first in its list so a line is written before the saves the same trigger starts, that
 * writes the triggers named in `traced`. The forms the page shows are the ones the
 * recipes define, and the actions are dispatched by the form runtime as they would be without the log.
 */
export function DemoForm({ name, fetch, log }: { name: LiveSaveFormName; fetch: FormFetch; log: Log }) {
	const { config, traced } = FORMS[name];
	const engine = createLiveSaveEngine(logFetch(fetch, log)).extend({ actions: [logTriggerAction(log)] });
	const traceEntry = { id: 'trace', $type: 'log_trigger', triggers: [...traced] };
	return <FormRenderer engine={engine} config={{ ...config, actions: [traceEntry, ...(config.actions ?? [])] }} />;
}
