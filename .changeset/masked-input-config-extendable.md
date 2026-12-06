---
'@schema-engine/forms': minor
---

- `MaskedInputFieldSchema` is a plain strict object, so `z.extend` takes it with a new `$type` or a replaced key, as it takes every other default element config schema. Before, its mask check made Zod refuse to replace a key, and `z.safeExtend` refused a new `$type` by type. The check is now `maskedInputConfigCheck`, which `MaskedInputElementContract.schema` applies, so a form validates a `masked-input` as before, with the same `forms/mask-pattern` and `forms/mask-definition` issues. An extension applies it again: `z.extend(MaskedInputFieldSchema, { $type: z.literal('card-number') }).check(maskedInputConfigCheck)`.
- Breaking: code that validated a config with `MaskedInputFieldSchema` alone no longer gets the mask issues: validate with `MaskedInputElementContract.schema` instead.
