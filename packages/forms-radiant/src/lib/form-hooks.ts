import type { FormStateContainer } from '@schema-engine/forms/state-container';

/**
 * What the lazy registrations ask of a form instance, installed by `lazy-element` when an app imports one and absent
 * otherwise.
 *
 * @remarks
 * The hooks are internal: they are not documented, not exported from a package entry and may change in any release.
 * They are plain calls and not DOM events so they name the actual instance and container, whatever tree the form is in,
 * and an app with no lazy registration allocates nothing for them.
 */
export interface FormHooks {
	/** The instance has a container: each time it binds a form and each time it connects again with the form it kept, before the context is published. */
	bind?: (instance: Element, container: FormStateContainer) => void;
	/** The instance left the page: it is held again by the next `bind`, which a reconnect makes. */
	release?: (instance: Element) => void;
	/** The instance's runtime is about to sync the controls into the container, as every validation, submit and step change that validates does first. */
	sync?: (instance: Element) => void;
	/** What the controls of the instance write to in place of `container`, whose native facts the hooks answer for a host they hold. */
	store?: (instance: Element, container: FormStateContainer) => FormStateContainer;
}

export const formHooks: FormHooks = {};
