import { customElement, prop, RadiantElement, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { RuiAlert, RuiAlertIcon } from '@ecopages/radiant-ui/alert';
import { FORM_ROOT, issueText, type FormSubmissionIssue } from '@schema-engine/forms/state-container';
import { formInstanceContext, type FormInstanceContextValue } from '../../contexts/form-instance-context.js';
import type { SubmissionCompleteDetail } from '../../components/form-instance.script.js';
import { mergeFieldGridHost } from '../../hooks/grid-styles.js';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import type { SubmissionAlertProps } from './form-submission-alert.types.js';

type AlertStatus = 'idle' | 'submitting' | 'success' | 'error';

/**
 * @remarks
 * On an error it shows the text of each failure `se-action-submit-complete` carries (the form's `formatIssue` at
 * `FORM_ROOT`, else the failure's `message`, such as the server's answer about the form), and `errorMessage`, else
 * its default, where there is no such text, as the React registry alert does.
 */
@customElement('se-submission-alert')
export class SeSubmissionAlert extends RadiantElement {
	declare readonly [JSX_PROPS]?: { config: SubmissionAlertProps };

	@prop({ type: Object }) config!: SubmissionAlertProps;

	@state protected status: AlertStatus = 'idle';
	/** Why the last submission failed, from `se-action-submit-complete`. */
	@state protected failures: readonly FormSubmissionIssue[] = [];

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

		const onSubmitStart = () => {
			this.failures = [];
			this.setStatus('submitting');
		};
		const onSubmitComplete = (event: Event) => {
			const { detail } = event as CustomEvent<Partial<SubmissionCompleteDetail> | undefined>;
			this.failures = detail?.failures ?? [];
			this.setStatus(detail?.succeeded !== false ? 'success' : 'error');
		};
		const onInvalid = () => {
			this.failures = [];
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
			const texts = this.failures.map(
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

export function FormSubmissionAlert(config: SubmissionAlertProps) {
	const fieldHost = mergeFieldGridHost(config.grid, config.style);

	return (
		<SeSubmissionAlert
			classes={['se-form-field', fieldHost.className, config.className]}
			data-se-theme={fieldHost.themeId}
			style={fieldHost.style}
			config={config}
		/>
	);
}
