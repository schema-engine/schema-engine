---
'@schema-engine/forms': patch
---

Fix: an esbuild bundle of the forms engine no longer includes every zod locale it never loads. The engine now reads the few zod members it needs by name instead of through the `core` namespace, which cuts `createFormEngine` from about 128 KB to 70 KB gzipped, and the renderer packages shrink with it.
