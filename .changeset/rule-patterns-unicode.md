---
'@schema-engine/forms': minor
---

Every regular expression in a form config is read in Unicode mode (the `u` flag), as masked-input `definitions` are. The `value` of a `pattern` rule, the `pattern` of an `email` rule, and the `protocol` and `hostname` of a `url` rule are now checked by `validateForm` and run on a value in that mode, so `^\p{L}+$` takes `Müller` and refuses the text `p{L}`, and `.` matches an emoji or another astral character whole.

Breaking: a source that compiles only without the `u` flag, such as `\-` outside a class, `\_`, `\@`, `\:`, or a lone `]` or `{`, now fails `validateForm` with `forms/invalid-pattern` at that option (its message names Unicode mode and the `u` flag). To migrate, write the pattern as a Unicode-mode regular expression: drop the needless escape (`-` for `\-`, `@` for `\@`), and put literal punctuation in a class (`[-]`, `[\]]`, `[{]`).
