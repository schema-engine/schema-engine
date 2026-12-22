# Storybook shadcn UI kit

shadcn's own Base UI components. Registry sources import `@/components/ui/*` from the consumer's install, so Storybook, the docs, the tests of `@schema-engine/forms-react` and the type check of the shared and Base UI registry sources resolve them here; `cn` is in [`../lib/utils.ts`](../lib/utils.ts). The Radix and React Aria ports have their own copies in [`registry/radix/ui`](../../../../registry/radix/ui) and [`registry/aria/ui`](../../../../registry/aria/ui).

Storybook aliases `@/components/ui` here so demos render with the **base-nova** shadcn kit (`components.json` → `style: base-nova`). Reinstall with:

```sh
pnpm dlx shadcn@latest add --overwrite --yes --path .storybook/ui <component>
```

Do not import from this folder in library code.
