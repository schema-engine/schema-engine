---
'@schema-engine/forms-react': minor
---

Remove `useLayoutThemeId()`. The id of the layout theme is `useLayoutTheme().id`, so the package had two ways to read one value.

Before:

```ts
const themeId = useLayoutThemeId();
```

After:

```ts
const themeId = useLayoutTheme().id;
```
