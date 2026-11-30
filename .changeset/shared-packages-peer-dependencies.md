---
'@schema-engine/registry': minor
'@schema-engine/layout': minor
'@schema-engine/actions': minor
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

The Schema Engine packages that an app shares between packages are now peer dependencies, so an install holds one copy of each. A second copy of `@schema-engine/registry` would have its own `RegistryError`, so `instanceof RegistryError` failed for an error thrown from the other copy; the layout theme brand already guarded against duplicates for the same reason.

- `@schema-engine/registry` is a peer dependency of `@schema-engine/layout`, `@schema-engine/actions`, `@schema-engine/forms` and `@schema-engine/forms-radiant`.
- `@schema-engine/layout` and `@schema-engine/actions` are peer dependencies of `@schema-engine/forms`.
- None of them is a regular dependency any more. Install the packages you use next to the ones they share:

```sh
# Before: pnpm add @schema-engine/forms zod
pnpm add @schema-engine/forms @schema-engine/layout @schema-engine/actions @schema-engine/registry zod

# Before: pnpm add @schema-engine/layout zod
pnpm add @schema-engine/layout @schema-engine/registry zod

# Before: pnpm add @schema-engine/actions zod
pnpm add @schema-engine/actions @schema-engine/registry zod
```

A renderer takes the same set as `@schema-engine/forms` plus itself: `pnpm add @schema-engine/forms-react @schema-engine/forms @schema-engine/layout @schema-engine/actions @schema-engine/registry react react-dom zod`, and for Radiant `@schema-engine/forms-radiant` with its `@ecopages` packages. `RegistryError` carries no brand: a package manager reports a missing or mismatched peer, which is the install to fix.
