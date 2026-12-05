---
'@schema-engine/forms': patch
---

The value of a `select`, `combobox`, `radio` and `checkbox-group` holds only options that are not `disabled`, as a native select does not submit one: `engine.submissionSchema` refuses a disabled option, so a submission with one fails and a `defaultValues` entry naming one is dropped with a warning. A field whose every option is disabled accepts no option.
