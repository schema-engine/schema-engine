---
'@schema-engine/forms': minor
---

Send the `submit` action's metadata under `__metadata`, not `metadata`. The action added the context's `metadata` to the values under the key `metadata`, so a field named `metadata` was overwritten and never reached the server. Names that start with `__` are reserved for the engine (a field name or `payload` key cannot take one), so the two can no longer collide.

Breaking: a server that read the action's timing reads `__metadata` instead, and a `transformData` that read `data.metadata` reads `data.__metadata`.

Before:

```
metadata.stepStartTime=1764950400000
metadata.totalFormTime=1000
metadata.userInteractions=5
```

After:

```
__metadata.stepStartTime=1764950400000
__metadata.totalFormTime=1000
__metadata.userInteractions=5
```
