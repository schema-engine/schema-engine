/**
 * Each element registration of the package by name, each loadable alone.
 *
 * @remarks
 * A registration imports only its own widget, so an engine built from a few of them bundles only those elements.
 * `schemaFormRegistrations`, on the package root, lists all of them.
 */
export { InputElementRegistration } from '../elements/inputs/form-input.registration.js';
export { TextareaElementRegistration } from '../elements/inputs/form-textarea.registration.js';
export { NumberElementRegistration } from '../elements/inputs/form-number.registration.js';
export { SelectElementRegistration } from '../elements/inputs/form-select.registration.js';
export { CheckboxElementRegistration } from '../elements/inputs/form-checkbox.registration.js';
export { CheckboxGroupElementRegistration } from '../elements/inputs/form-checkbox-group.registration.js';
export { SwitchElementRegistration } from '../elements/inputs/form-switch.registration.js';
export { RadioElementRegistration } from '../elements/inputs/form-radio.registration.js';
export { SliderElementRegistration } from '../elements/inputs/form-slider.registration.js';
export { ComboboxElementRegistration } from '../elements/inputs/form-combobox.registration.js';
export { DropZoneElementRegistration } from '../elements/inputs/form-drop-zone.registration.js';
export { FieldSetRegistration } from '../elements/inputs/form-fieldset.registration.js';
export { InputOTPElementRegistration } from '../elements/inputs/form-input-otp.registration.js';
export { MaskedInputElementRegistration } from '../elements/inputs/form-masked-input.registration.js';
export { ArrayElementRegistration } from '../elements/inputs/form-array-elements.registration.js';
export { SubmitButtonElementRegistration } from '../elements/actions/submit-button.registration.js';
export { SubmissionAlertElementRegistration } from '../elements/content/form-submission-alert.registration.js';

/**
 * The components the registrations render with, as types only: an app that publishes declarations of its own names a
 * registration's `render` by these.
 */
export type { SubmitButton } from '../elements/actions/submit-button.js';
export type { FormSubmissionAlert } from '../elements/content/form-submission-alert.js';
export type { FormArrayElements } from '../elements/inputs/form-array-elements.js';
export type { FormCheckboxGroup } from '../elements/inputs/form-checkbox-group.js';
export type { FormCheckbox } from '../elements/inputs/form-checkbox.js';
export type { FormCombobox } from '../elements/inputs/form-combobox.js';
export type { FormDropZone } from '../elements/inputs/form-drop-zone.js';
export type { FormFieldSet } from '../elements/inputs/form-fieldset.js';
export type { FormInputOTP } from '../elements/inputs/form-input-otp.js';
export type { FormInput } from '../elements/inputs/form-input.js';
export type { FormMaskedInput } from '../elements/inputs/form-masked-input.js';
export type { FormNumber } from '../elements/inputs/form-number.js';
export type { FormRadio } from '../elements/inputs/form-radio.js';
export type { FormSelect } from '../elements/inputs/form-select.js';
export type { FormSlider } from '../elements/inputs/form-slider.js';
export type { FormSwitch } from '../elements/inputs/form-switch.js';
export type { FormTextarea } from '../elements/inputs/form-textarea.js';
