/**
 * The event a form instance dispatches on itself, bubbling, each time it binds a form and each time it connects again
 * with the form it kept: its `detail` is the form's state container.
 *
 * @remarks
 * The event name and its detail are internal: they are not documented, not exported from a package entry and may
 * change in any release.
 *
 * It lets code that only some apps load, such as the lazy registrations, follow the forms on the page without every
 * app carrying that code in the form instance.
 */
export const FORM_BOUND_EVENT = 'se-form-bound';
