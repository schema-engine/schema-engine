import { formDataEntries } from '@schema-engine/forms';

/**
 * Replaces what a form is about to send with the submission's values, keeping the entries in `keep`.
 *
 * @remarks
 * Meant for the `formdata` event of the inner form, right before a native post: the DOM holds controls that
 * took no part (hidden by a constraint, disabled) and lacks what travels with every submission (the config's
 * `payload`), so the container's passed values are the one source of what is posted.
 */
export function replaceFormData(
	formData: FormData,
	values: Readonly<Record<string, unknown>>,
	keep: ReadonlyArray<{ readonly name: string; readonly value: string }> = [],
): void {
	for (const name of new Set(formData.keys())) formData.delete(name);
	for (const [name, value] of formDataEntries(values)) formData.append(name, value);
	for (const { name, value } of keep) formData.set(name, value);
}
