---
'@schema-engine/forms': patch
---

Fix the value of `input-otp` accepting characters its `allowedCharacters` does not allow: a server accepted `'abcdef'` for a numeric code that both widgets refuse. The value schema now holds each character to `allowedCharacters` (digits when absent, ASCII letters and digits with `alphanumeric`), in `submissionSchema` and in field validation.
