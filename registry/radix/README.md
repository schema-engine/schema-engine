# Radix UI registry

Radix UI port of the Schema Engine shadcn form registry.

```sh
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-form-radix
```

Source: `registry/radix/primitives/` overrides the combobox (Popover + Command), the multiple select (Radix's select
chooses one value, so it keeps the list open, marks the chosen options and drops the list below the trigger), the number
field and the popover button, which gives Radix's `PopoverTrigger` its button through `asChild` for the date, date range and phone country
popovers; the phone input, drop zone, and masked input come from `registry/shared/primitives/`. Form wrappers come from `registry/shared/forms/`, except the slider
in `registry/radix/overlays/forms/`: it renders Radix's slider itself, not your `ui/slider`, because shadcn's passes no
props to its thumbs, which is where Radix takes a thumb's name from. Style it in the copied file.

`registry/radix/ui/` holds shadcn's own Radix components (alert, badge, button, calendar, checkbox, command, dialog, input,
input-group, input-otp, label, popover, radio-group, select, separator, switch, textarea), copied from a project made with
`shadcn init --base radix` (CLI 4.24.1) with `from "cn"` changed to `@/lib/utils`: the port is type-checked against them,
with the shared files it ships, and tested with them. When shadcn changes a component, copy it again the same way.
`registry/radix/type-tests/` holds callers written against an earlier release of a primitive, which have to keep
type-checking.

Use this aggregate when your project is initialized with `pnpm dlx shadcn@latest init -b radix`.
