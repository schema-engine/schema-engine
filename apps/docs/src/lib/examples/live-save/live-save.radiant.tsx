import type { FormFetch } from '@schema-engine/forms';
import { createRadiantFormEngine, FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { draftActions } from './draft-actions';
import { draftForm } from './draft-config';
import { saveFieldAction } from './field-actions';
import { profileForm } from './field-config';
import { logFetch, logTriggerAction, type Log } from './log';
import { signupActions } from './step-actions';
import { signupForm } from './step-config';

/** What a form of this example needs: the `fetch` it saves through, and the log that shows what it did. */
export interface LiveSaveProps {
	fetch: FormFetch;
	log: Log;
}

/** The draft form: `auto_save` writes the draft while the visitor types, `reset` removes it after a send. */
export function DraftForm({ fetch, log }: LiveSaveProps) {
	const requests = logFetch(fetch, log);
	const engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
		actions: [...draftActions(requests), logTriggerAction(log)],
		fetch: requests,
	});
	return <FormRenderer engine={engine} config={draftForm} />;
}

/** The profile form: the email is saved when the visitor leaves it, if it is valid. */
export function ProfileForm({ fetch, log }: LiveSaveProps) {
	const engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
		actions: [saveFieldAction, logTriggerAction(log)],
		fetch: logFetch(fetch, log),
	});
	return <FormRenderer engine={engine} config={profileForm} />;
}

/** The signup form: its progress is saved when the visitor moves on, sends it or removes the form. */
export function SignupForm({ fetch, log }: LiveSaveProps) {
	const engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
		actions: [...signupActions, logTriggerAction(log)],
		fetch: logFetch(fetch, log),
	});
	return <FormRenderer engine={engine} config={signupForm} />;
}

/** Writes the lines of `log` into `list`, an `<ol>` of the page, as they are added; the returned function stops it. */
export function showLog(list: HTMLElement, log: Log): () => void {
	const render = () => {
		list.replaceChildren(
			...log.entries.map((entry) => {
				const line = document.createElement('li');
				line.dataset.kind = entry.kind;
				line.dataset.at = String(entry.at);
				const time = document.createElement('time');
				time.textContent = `${(entry.at / 1000).toFixed(2)} s`;
				line.append(time, ' ', entry.text);
				return line;
			}),
		);
	};
	render();
	return log.subscribe(render);
}
