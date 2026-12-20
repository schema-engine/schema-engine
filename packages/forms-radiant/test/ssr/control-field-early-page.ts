/**
 * The scripts of an application with tags of its own, imported into a frame once the visitor has acted on the server's
 * markup: the package's modules run when this one is imported, the module that defines the tags when the frame imports
 * it, and {@link assignEngine} last.
 */
import '@ecopages/radiant/client/install-hydrator';
import type { createFormEngine } from '@schema-engine/forms';
import { FormController } from '@schema-engine/forms-radiant';

/** Assigns `engine` to the form in `root`, and returns a reader of its state container. */
export function assignEngine(root: ParentNode, engine: ReturnType<typeof createFormEngine>) {
	root.querySelector('se-form-renderer')!.engine = engine;
	const form = new FormController(root.querySelector('rui-form')!);
	return () => form.container;
}
