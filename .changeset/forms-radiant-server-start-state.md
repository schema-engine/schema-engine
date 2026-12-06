---
'@schema-engine/forms-radiant': patch
---

A Forms Radiant form rendered on the server now shows the state the browser starts from in more places. A field inside a group or a nested list renders its start value (a `defaultValues` entry, a snapshot value, or no value when its default is refused), not its own `defaultValue`. A list the start values leave out renders no rows from its own `defaultValue`, and a row added to it later does not show them either. A step whose constraints skip it at the start is hidden in the markup, and the step header, progress and step counter count only the steps that are not skipped, so a single-step view no longer changes its header when it hydrates. A row added in the browser renders the value it was created with, so a number default off the `step` grid (`1.5` with `step: 1`) no longer fails validation on an untouched form. A step header whose only content is a description it does not show renders nothing instead of an empty, visually hidden header.
