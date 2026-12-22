import {
	InputOTPElementContract,
	type ElementBinding,
	type InputOTPFieldConfig,
} from '@schema-engine/forms/default-elements';
import { FormInputOTP, INPUT_OTP_TAG } from '../../elements/inputs/form-input-otp.view.js';
import { lazyRender } from '../../lib/lazy-element.js';
import { loadWidgets } from './load-widgets.js';

/** The lazy registration of the InputOTP: the widget loads with the others, as one chunk, on first use. */
export const lazyInputOTP = () =>
	({
		...InputOTPElementContract,
		render: lazyRender<InputOTPFieldConfig & { ownDisabled?: boolean }>(INPUT_OTP_TAG, loadWidgets, FormInputOTP),
	}) satisfies ElementBinding<typeof InputOTPElementContract>;
