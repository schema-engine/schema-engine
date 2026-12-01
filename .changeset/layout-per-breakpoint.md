---
'@schema-engine/layout': patch
---

`perBreakpoint(schema)` is exported: it builds the strict `{ default, sm, md, lg, xl, '2xl' }` object of optional entries that layout's own `responsive` keys use, so a schema that restricts what an item may set per breakpoint no longer copies the breakpoint names. It takes a classic `zod` schema as well as a Zod Mini one.

```ts
import * as z from 'zod';
import { perBreakpoint } from '@schema-engine/layout';

const Entry = z.object({ columns: z.number() });

// Before: the schema wrote { default, sm, md, lg, xl, '2xl' } by hand and drifted if the names changed.
// After:
const Responsive = z.optional(perBreakpoint(Entry));
```
