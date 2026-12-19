---
'@schema-engine/forms': minor
'@schema-engine/layout': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

Peer range change: the `zod` peer of these packages is now `^4.6.6` (was `^4.5.0`). Update zod to 4.6.6 or later: 4.6.5 and earlier let a large array submitted to an array schema exhaust memory (GHSA-mrhx-c7xc-m3w5), and 4.6 also fixes the JSON Schema output of chained checks. Check: `npm ls zod` (or `pnpm why zod`) lists no version below 4.6.6.
