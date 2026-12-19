# shadcn stubs

Registry sources import `@/components/ui/*` and `@/lib/utils` — files that belong to the **consumer's** shadcn install,
not to this repo. These stubs stand in for that install so `registry/*` can be typechecked and unit-tested here without
any app in the workspace owning a UI kit.

They are deliberately minimal: each one forwards its props to a native element so rendering works, and accepts the
superset of props the three bases pass (`variant`, `size`, `asChild`, `render`, …) so typechecking works. They are not
styled and are never published — no registry item references them.

A base can override a stub in `registry/<base>/ui-stubs/` when its wrappers expect a different prop shape; React Aria
does this because its wrappers pass `isSelected` / `selectedKey` instead of `checked` / `value`. The overrides are not
stubs but shadcn's own components: Radix's `popover`, `button`, `checkbox`, `select` and `command`, and every React Aria
component the port imports (`alert`, `badge`, `button`, `calendar`, `checkbox`, `input`, `input-group`, `input-otp`,
`label`, `popover`, `radio-group`, `select`, `separator`, `slider`, `switch`, `textarea`), since a stub that accepts every
base's props hides a prop a base does not have. The Base UI port is type-checked against Storybook's copy of shadcn's
`select` for the same reason.

The `calendar` is no stub: a stand-in would hide what an app gets, so the type-check of the shared and Radix sources, the browser tests and the docs resolve `@/components/ui/calendar` to
Storybook's copy of shadcn's calendar (`packages/forms-react/.storybook/ui/calendar.tsx`), as the Base UI port does for `select`. The React Aria port is the exception: its `calendar` is the React Aria one in `registry/aria/ui-stubs`.
