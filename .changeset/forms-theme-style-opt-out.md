---
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

Add `themeStyle` to `FormRenderer` in both renderers, `true` by default. `themeStyle={false}` renders no inline `<style data-se-theme-css>` for the form, for a page that ships `engine.getLayout().css` itself, as a file or a `<style>` of its own after its `@layer` order statement: for example under a Content Security Policy without `'unsafe-inline'` styles, or one that allows only a `<style>` with its nonce. Otherwise each form renders its own copy, as before. In React, switching the prop keeps the form's state.
