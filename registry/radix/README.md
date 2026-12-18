# Radix UI registry

Radix UI port of the Schema Engine shadcn form registry.

```sh
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-form-radix
```

Source: `registry/radix/primitives/` overrides only the combobox (Popover + Command); the phone input, drop zone, and
masked input come from `registry/shared/primitives/`. Form wrappers come from `registry/shared/forms/`, except the slider
in `registry/radix/overlays/forms/`: it renders Radix's slider itself, not your `ui/slider`, because shadcn's passes no
props to its thumbs, which is where Radix takes a thumb's name from. Style it in the copied file.

Use this aggregate when your project is initialized with `pnpm dlx shadcn@latest init -b radix`.
