import { mergeFieldGridHost } from '../../hooks/grid-styles.js';
import type { SubmissionAlertProps } from './form-submission-alert.types.js';

/** The tag of the host the field prints and the module of `form-submission-alert` defines. */
export const SUBMISSION_ALERT_TAG = 'se-submission-alert';

const Host = SUBMISSION_ALERT_TAG;

export function FormSubmissionAlert(config: SubmissionAlertProps) {
	const fieldHost = mergeFieldGridHost(config.grid, config.style);

	return (
		<Host
			classes={['se-form-field', fieldHost.className, config.className]}
			data-se-theme={fieldHost.themeId}
			style={fieldHost.style}
			config={config}
		/>
	);
}
