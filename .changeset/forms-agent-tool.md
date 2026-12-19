---
'@schema-engine/forms': minor
---

The agent tool now fills the form as one change and no longer writes a `readOnly` field, which the submission JSON Schema now marks `readOnly`. A call cancelled while the form is checked stops the submission it started and takes back only what nobody changed since; one cancelled after the submit actions started runs to its end and takes nothing back.
