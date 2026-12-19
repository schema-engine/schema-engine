/**
 * The scripts of a page with a server-rendered form, imported into a frame once the visitor has acted on its markup:
 * the frame has a registry of its own, so the elements are defined in the order an application's modules define them,
 * Radiant UI's before the form's.
 */
import '@ecopages/radiant/client/install-hydrator';
import { createRadiantFormEngine, FormController, schemaFormRegistrations } from '@/index';

/** Assigns the engine to the form of the page, and returns a reader of its values, `undefined` until it has them. */
export function assignEngine(): () => Readonly<Record<string, unknown>> | undefined {
	for (const renderer of document.querySelectorAll('se-form-renderer')) {
		renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	}
	const form = new FormController(document.querySelector('rui-form')!);
	return () => form.container?.getSnapshot().values;
}
