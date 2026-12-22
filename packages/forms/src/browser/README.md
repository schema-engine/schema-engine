# Browser entry point

Import from `@schema-engine/forms/browser` for integrations that use browser
storage or analytics globals. The package root remains safe for server-side
and runtime-neutral engine use.

This entry point exports the consent and GTM tools, a localStorage adapter,
preconfigured auto-save, reset, and GTM action registrations, and
`focusStep(root, stepId)`, which a renderer passes as its runtime host's
`focusStep`. Auto-save requires
consent before writing. Auto-save and reset use the shared
`autosave_<formId>` storage key, or the key of the `getStorageKey(formId)` option
of the factory, which both receive, and revoking consent removes those drafts.
The localStorage adapter tracks every key it writes, so consent revocation
removes drafts at a custom key as well.
`GDPRConsent` stores consent only; drafts are written by `auto_save`, removed by
`reset` and read with `loadDraft(storage, key)` from the package root.
Revocation removes the keys the adapters over that storage recorded, and once
more after a save of theirs still writing, so a save already past its consent
check leaves no draft. That order is kept per adapter object, so give one
adapter per Web Storage (`localStorageAutoSaveStorage`, or one
`createLocalStorageAutoSaveStorage(storage)`) to the actions and to `loadDraft`.
Drafts written to storage directly, or by a custom `AutoSaveStorage`, are left
in place.

The action-registration factory accepts storage, consent, confirmation, and
draft-key (`getStorageKey`) ports so hosts can use isolated adapters in tests or supply their own browser
policy.
