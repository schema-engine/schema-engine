# React Aria registry

React Aria port of the Schema Engine shadcn form registry.

This port is written against shadcn's React Aria components, not against an API of this repository: a button takes `isDisabled` and `onPress`, a popover is a `PopoverTrigger` around the trigger and the `Popover`, and the calendars take `@internationalized/date` values.

```sh
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-form-aria
```

Source: `registry/aria/primitives/` overrides the combobox, number field, phone input, drop zone and date picker (single and range) primitives with
`react-aria-components` implementations; the masked input comes from `registry/shared/primitives/`. Form wrappers come
from `registry/shared/forms/`, except the ones in `registry/aria/overlays/forms/`, which bind RAC-style control props
(`isSelected`, `selectedKey`, `minValue`, etc.), and by the array elements and the two wizard blocks (`registry/aria/overlays/forms/recipes/`), which pass `isDisabled` and `onPress` to a button.

Use this aggregate when your project is initialized with `pnpm dlx shadcn@latest init --base aria`.

## Type-checking

`registry/aria/ui/` holds shadcn's own React Aria components (alert, badge, button, calendar, checkbox, input, input-group,
input-otp, label, popover, radio-group, select, separator, slider, switch, textarea), copied from a project made with
`shadcn init --base aria` (CLI 4.24.1) with `from "cn"` changed to `@/lib/utils`. `tsconfig.json` resolves `@/components/ui/*` to
them alone and checks every override and every shared file the aggregate installs (not the shared files an override shadows, nor the barrels, which import their siblings relatively and would pull the shadowed file in), so a prop the real component lacks fails
`pnpm --filter @schema-engine/registry-files check-types` here. When shadcn changes a component, copy it again the same way.
