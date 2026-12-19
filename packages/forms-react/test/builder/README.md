# React engine tests

An engine holds only what it was given, so two engines in one app can have different element sets.

- `multiple-builders-type-isolation.test.ts`: two engines share no registration, a headless `createFormEngine` registers
  no React recipe, and each engine's types name only its own registrations.
- `react-builder.test.ts`: registering elements and recipes, `extend`, the metadata of a registration and reading the
  registries back.

Run them from the repository root:

```bash
pnpm --filter @schema-engine/forms-react exec vitest run test/builder
```
