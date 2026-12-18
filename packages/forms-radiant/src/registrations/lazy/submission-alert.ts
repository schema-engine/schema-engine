import { SubmissionAlertElementContract, type ElementBinding } from '@schema-engine/forms/default-elements';
import { FormSubmissionAlert, SUBMISSION_ALERT_TAG } from '../../elements/content/form-submission-alert.view.js';
import { lazyRender } from '../../lib/lazy-element.js';
import { loadWidgets } from './load-widgets.js';

/** The lazy registration of the SubmissionAlert: the widget loads with the others, as one chunk, on first use. */
export const lazySubmissionAlert = () =>
	({
		...SubmissionAlertElementContract,
		render: lazyRender(SUBMISSION_ALERT_TAG, loadWidgets, FormSubmissionAlert),
	}) satisfies ElementBinding<typeof SubmissionAlertElementContract>;
