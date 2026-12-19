import { InputElementRegistration } from '../elements/inputs/form-input.registration.js';
import { TextareaElementRegistration } from '../elements/inputs/form-textarea.registration.js';
import { NumberElementRegistration } from '../elements/inputs/form-number.registration.js';
import { SelectElementRegistration } from '../elements/inputs/form-select.registration.js';
import { CheckboxElementRegistration } from '../elements/inputs/form-checkbox.registration.js';
import { SwitchElementRegistration } from '../elements/inputs/form-switch.registration.js';
import { FieldSetRegistration } from '../elements/inputs/form-fieldset.registration.js';
import { ArrayElementRegistration } from '../elements/inputs/form-array-elements.registration.js';
import { SubmitButtonElementRegistration } from '../elements/actions/submit-button.registration.js';
import { lazyCombobox } from './lazy/combobox.js';
import { lazySlider } from './lazy/slider.js';
import { lazyCheckboxGroup } from './lazy/checkbox-group.js';
import { lazyRadio } from './lazy/radio.js';
import { lazyDropZone } from './lazy/drop-zone.js';
import { lazyMaskedInput } from './lazy/masked-input.js';
import { lazyInputOTP } from './lazy/input-otp.js';
import { lazySubmissionAlert } from './lazy/submission-alert.js';

export { loadLazyElements } from '../lib/lazy-element.js';

/**
 * The registrations of `schemaFormRegistrations`, in the same order, with the eight widgets that have a host of their
 * own loading on first use: the combobox, slider, checkbox group, radio group, drop zone, masked input, one-time code
 * and submission alert.
 *
 * @remarks
 * Each lazy registration keeps the `$type`, schema and metadata of its eager one, so a form config validates the
 * same. The other nine stay eager. The input, textarea, select, fieldset and submit button are what most forms use. The
 * number, checkbox and switch render Radiant UI's own elements, the number inside `se-number`, and each Radiant UI entry
 * holds the markup functions and the element in one module, so naming them loads the element, and a lazy variant would
 * copy their markup. The array renders its rows itself. Annotated as a tuple for the reason `schemaFormRegistrations` is.
 *
 * The eight load as one chunk, not each as a chunk of its own: a bundler that splits at each `import()` cuts the shared
 * code of the first load into pieces that compress worse, and eight chunks made the first load larger than the eager
 * app's on Brotli. The cost is that a form that renders one of the eight downloads all eight, so this list is for an
 * app that registers everything, and one that knows its elements registers the named eager registrations instead. What
 * it gains is JavaScript not parsed on the first load (about 63 KiB minified) and about 4 KiB of Brotli on the wire.
 *
 * A field whose widget is not defined yet is read-only and reported as a `loadPending` fact, which blocks the submit,
 * until the widget arrives. A widget whose module fails to load replaces it with `loadFailed` until a press, focus, click or
 * submit in the form loads it again.
 */
export const lazySchemaFormRegistrations: readonly [
	typeof InputElementRegistration,
	typeof TextareaElementRegistration,
	typeof NumberElementRegistration,
	typeof SelectElementRegistration,
	typeof CheckboxElementRegistration,
	ReturnType<typeof lazyCheckboxGroup>,
	typeof SwitchElementRegistration,
	ReturnType<typeof lazyRadio>,
	ReturnType<typeof lazySlider>,
	ReturnType<typeof lazyCombobox>,
	ReturnType<typeof lazyDropZone>,
	typeof FieldSetRegistration,
	ReturnType<typeof lazyInputOTP>,
	ReturnType<typeof lazyMaskedInput>,
	typeof ArrayElementRegistration,
	typeof SubmitButtonElementRegistration,
	ReturnType<typeof lazySubmissionAlert>,
] = [
	InputElementRegistration,
	TextareaElementRegistration,
	NumberElementRegistration,
	SelectElementRegistration,
	CheckboxElementRegistration,
	/* @__PURE__ */ lazyCheckboxGroup(),
	SwitchElementRegistration,
	/* @__PURE__ */ lazyRadio(),
	/* @__PURE__ */ lazySlider(),
	/* @__PURE__ */ lazyCombobox(),
	/* @__PURE__ */ lazyDropZone(),
	FieldSetRegistration,
	/* @__PURE__ */ lazyInputOTP(),
	/* @__PURE__ */ lazyMaskedInput(),
	ArrayElementRegistration,
	SubmitButtonElementRegistration,
	/* @__PURE__ */ lazySubmissionAlert(),
];
