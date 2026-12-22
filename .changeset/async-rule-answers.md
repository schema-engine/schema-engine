---
'@schema-engine/forms': patch
---

Answers of async rules now belong to one form: a runtime keeps them until `reset` and each `validateFormValues` call starts empty, so users of one server no longer share them; code that builds its own validation context can pass a `Map` as `answerCache`. A custom async rule no longer gives one file's, set's or date's answer to another, and an overtaken check never replaces a newer answer.
