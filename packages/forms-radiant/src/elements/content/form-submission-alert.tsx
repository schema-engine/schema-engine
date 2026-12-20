import { customElement, prop, RadiantElement, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { RuiAlert, RuiAlertIcon } from '@ecopages/radiant-ui/alert';
import type { FormSubmissionState } from '@schema-engine/forms';
import { FORM_ROOT, issueText } from '@schema-engine/forms/state-container';
import { formInstanceContext, type FormInstanceContextValue } from '../../contexts/form-instance-context.js';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import type { SubmissionAlertProps } from './form-submission-alert.types.js';
import { SUBMISSION_ALERT_TAG } from './form-submission-alert.view.js';

type AlertStatus = 'idle' | 'submitting' | 'success' | 'error';

/**
 * The status the alert shows for a submission that is already under way or over when it connects.
 *
 * @remarks
 * `idle` stays `idle`. A validation that refused the submission, a submission that was cleared with `clearSubmission` and
 * one that was overtaken all leave the runtime in the same state, `idle` with a positive `submitCount`, so the alert
 * cannot tell them apart and shows none: a late alert misses a refused validation, which the errors of the fields
 * and the focus the form moved to the first of them already tell the visitor.
 */
function statusOf(submission: FormSubmissionState | undefined): AlertStatus {
	if (!submission || submission.status === 'idle' || submission.status === 'validating') return 'idle';
	return submission.status;
}

/**
 * @remarks
 * A host that arrives after a submission ended, as a lazy one does, shows that submission's result when it connects.
 *
 * On an error it shows the text of each failure of the instance's submission (the form's `formatIssue` at
 * `FORM_ROOT`, else the failure's `message`, such as the server's answer about the form), and `errorMessage`, else
 * its default, where there is no such text: the texts the React registry alert shows, as a list only when there are several.
 */
@customElement(SUBMISSION_ALERT_TAG)
export class SeSubmissionAlert extends RadiantElement {
	declare readonly [JSX_PROPS]?: { config: SubmissionAlertProps };

	@prop({ type: Object }) config!: SubmissionAlertProps;

	@state protected status: AlertStatus = 'idle';

	@contextSelector({ context: formInstanceContext })
	protected instance?: FormInstanceContextValue;
	private dismissTimer?: ReturnType<typeof setTimeout>;

	private setStatus(next: AlertStatus): void {
		this.status = next;
		if (this.dismissTimer) {
			clearTimeout(this.dismissTimer);
			this.dismissTimer = undefined;
		}
		const config = this.config;
		if (config?.autoDismiss && next === 'success') {
			this.dismissTimer = setTimeout(() => {
				this.status = 'idle';
			}, config.autoDismiss);
		}
	}

	protected override onConnected(): void {
		const form = this.closest('rui-form');
		if (!form) {
			return;
		}

		this.setStatus(statusOf(this.instance?.submission));

		const onSubmitStart = () => {
			this.setStatus('submitting');
		};
		const onSubmitComplete = (event: Event) => {
			const custom = event as CustomEvent<{ succeeded?: boolean }>;
			this.setStatus(custom.detail?.succeeded !== false ? 'success' : 'error');
		};
		const onInvalid = () => {
			this.setStatus('error');
		};

		form.addEventListener('se-action-submit-start', onSubmitStart);
		form.addEventListener('se-action-submit-complete', onSubmitComplete);
		form.addEventListener('se-action-submit-invalid', onInvalid);
		this.registerCleanupCallback(() => {
			if (this.dismissTimer) {
				clearTimeout(this.dismissTimer);
			}
			form.removeEventListener('se-action-submit-start', onSubmitStart);
			form.removeEventListener('se-action-submit-complete', onSubmitComplete);
			form.removeEventListener('se-action-submit-invalid', onInvalid);
		});
	}

	override render(): JsxRenderable {
		const config = this.config;
		if (!config) {
			return null;
		}

		const showOn = config.showOn ?? ['error', 'success'];
		if (!showOn.includes(this.status)) {
			return null;
		}

		if (this.status === 'submitting') {
			return (
				<RuiAlert variant="info" layout="inline">
					<RuiAlertIcon variant="info" />
					{config.submittingMessage || 'Submitting form...'}
				</RuiAlert>
			);
		}

		if (this.status === 'success') {
			return (
				<RuiAlert variant="success" layout="inline">
					<RuiAlertIcon variant="success" />
					{config.successMessage || 'Form submitted successfully'}
				</RuiAlert>
			);
		}

		if (this.status === 'error') {
			const fallback = config.errorMessage || 'An error occurred during submission';
			const texts = (this.instance?.submission.failures ?? []).map(
				(failure) => issueText(failure, FORM_ROOT, this.instance?.formatIssue) ?? fallback,
			);
			return (
				<RuiAlert variant="error" layout="inline">
					<RuiAlertIcon variant="error" />
					{texts.length > 1 ? (
						<ul>
							{texts.map((text) => (
								<li>{text}</li>
							))}
						</ul>
					) : (
						(texts[0] ?? fallback)
					)}
				</RuiAlert>
			);
		}

		return null;
	}
}

export { FormSubmissionAlert } from './form-submission-alert.view.js';

declare global {
	interface HTMLElementTagNameMap {
		[SUBMISSION_ALERT_TAG]: SeSubmissionAlert;
	}
}
