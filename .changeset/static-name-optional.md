---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
---

- A static element needs no `name`: it holds no value. `BaseStaticSchema` is `BaseFieldSchema` with `name` optional, and `submit` and `submission-alert` extend it, so `{ $type: 'submission-alert' }` validates. Their JSON Schema no longer lists `name` as required, and the element types (`ElementConfig`, `NormalizedElementConfig`) make `name` optional where no engine types the element. An input and a container still require `name`. A static can still take a `name`, such as the submitter name of `submit`.
- A static element without a name is keyed by its `id` for its `constraints`, under the path of its container. `composeParticipationPath` is that rule, and both renderers use it.
- `validateForm` refuses an element that has `constraints` but neither a `name` (or only `name: ''`) nor an `id`, with `forms/constraints-without-key` (`{ type }`) at its `constraints`. Its constraints never applied, since nothing keyed what they decide, so a config that was accepted with them silently ignored is now refused: give the element an `id`.
- Forms React renders an element without a name: before, it threw while it read the element's state. `FormElement` takes a `scopePath`, the path of the enclosing object or row, which `FormElements` passes, so a static without a name follows its constraints as it does in Forms Radiant.
