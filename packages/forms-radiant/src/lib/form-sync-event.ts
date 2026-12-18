/**
 * The event a form instance dispatches on itself, bubbling, each time its runtime asks the controls to sync into the
 * state container, which every validation, submit and step change does first.
 *
 * @remarks
 * The event name is internal: it is not documented, not exported from a package entry and may change in any release.
 *
 * It lets code that only some apps load, such as the lazy registrations, see the form's fields before the form reads
 * them, whatever started the sync: a click, a native submit or a call in code that no event of the page precedes.
 */
export const FORM_SYNC_EVENT = 'se-form-sync';
