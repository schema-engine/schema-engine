---
'@schema-engine/forms': patch
---

The form runtime checks the values a form starts with, a field's own `defaultValue` and the rows a list starts with included, against what the form declares, as it already checked `defaultValues`. A config default the field refuses (a disabled option, or one it does not offer) is dropped with a warning that names the field, instead of starting the field with it and failing the submission with a `valueMismatch`. A dropped default of either source falls back to the other's when that one matches, and a list keeps its `defaultValues` rows as given; a list left without rows starts with none, not `minItems` of them. The warnings now read "The <source> of these fields do not match what the form declares and are dropped", and the error for a default that cannot be checked "could not be checked and are dropped".
