import { SubmitActionRegistration, type FormFetch } from '@schema-engine/forms';
import { createRadiantFormEngine, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { draftActions } from './draft-actions';
import { saveFieldAction } from './field-actions';
import { saveProgressAction } from './step-actions';

/**
 * The engine of the three forms: the actions their configs name, and the `fetch` they send through.
 *
 * @remarks
 * `fetch` is what actions receive as `context.fetch` and what the `async` rule uses, and what `auto_save` and `reset`
 * reach through the draft storage, so one function decides where every request of the forms goes. Render a form with
 * `<FormRenderer engine={engine} config={draftForm} />`, or with its own config in place of `draftForm`.
 */
export function createLiveSaveEngine(fetch: FormFetch) {
	return createRadiantFormEngine({
		elements: schemaFormRegistrations,
		actions: [SubmitActionRegistration, ...draftActions(fetch), saveFieldAction, saveProgressAction],
		fetch,
	});
}
