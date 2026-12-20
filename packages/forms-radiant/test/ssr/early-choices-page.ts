/**
 * The scripts of a page with a server-rendered form, imported into a frame once the visitor has acted on its markup:
 * the frame has a registry of its own, so the elements are defined in the order an application's modules define them,
 * Radiant UI's before the form's.
 */
import { createFormEngine } from '@schema-engine/forms';
import '@ecopages/radiant/client/install-hydrator';
import { FormController, schemaFormRegistrations } from '@/index';

/** Assigns the engine to the form of the page, and returns a reader of its state, `undefined` until it has one. */
export function assignEngine() {
	for (const renderer of document.querySelectorAll('se-form-renderer')) {
		renderer.engine = createFormEngine({ elements: schemaFormRegistrations });
	}
	const form = new FormController(document.querySelector('rui-form')!);
	return () => form.container?.getSnapshot();
}
