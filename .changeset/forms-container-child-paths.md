---
'@schema-engine/forms': minor
---

Containers declare their children with `childPaths`, and forms checks an element tree with the registry's `safeParseTree`. In 0.5 an input was a container because its schema declared `elements`. Now an element that holds `elements` adds `childPaths: [{ keys: ['elements'], list: true }]` to its registration, and `accepts: ['tab']` limits which elements it takes: an element outside the list is a `registry/not-accepted` issue at its `$type`. The schema still declares `elements`.

```ts
// before
defineInput({ $type: 'group', schema: GroupSchema /* declares elements */, metadata, render: Group });
defineInput({ $type: 'v-group', schema: valibotGroup, containerKind: 'object', metadata, render });

// after
defineInput({
	$type: 'group',
	schema: GroupSchema,
	childPaths: [{ keys: ['elements'], list: true }],
	metadata,
	render: Group,
});
defineInput({
	$type: 'tabs',
	schema: TabsSchema,
	childPaths: [{ keys: ['elements'], list: true, accepts: ['tab'] }],
	metadata,
	render: Tabs,
});
defineInput({
	$type: 'v-group',
	schema: valibotGroup,
	childPaths: [{ keys: ['elements'], list: true }],
	metadata,
	render,
});
```

- Write `childPaths` inline in `defineInput`: a `const` that holds the list widens its type and is refused.
- `containerKind` only says how the children make the value (`'object'` or `'array'`), so a container written with a Valibot or a hand-written schema declares `childPaths` as well. `value` is required exactly when there is no `childPaths`, for a schema of any Standard Schema library: a container that declares one is refused.
- Only an input can be a container, and only under `elements`, with `list: true`. A static layout element that holds `elements` becomes `defineInput` with `childPaths`.
- The compiler and `createFormEngine` check the declaration. `defineInput` reports a schema that declares `elements` without `childPaths` as `elementsWithoutChildPaths` (naming the `$type`), a key the schema does not declare as `childPathNotInSchema`, and `list: true` over a slot the schema types as no array as `listPathNotAnArray`; `defineStatic` with a schema that declares `elements` does not compile either. `createFormEngine` throws `RegistryError` `'invalid-child-paths'` for `childPaths` on a static element, more than one path, a key other than `elements`, a path without `list: true`, and `containerKind` without `childPaths`, and `'invalid-declaration'` for an element that states no `kind`, an input that declares neither `value` nor `childPaths`, a container that declares a `value`, and an element that declares an appearance axis the layout theme lacks. The errors that 0.5 already threw for a registration (no `kind`, no `value`, an unknown axis) were plain `Error`s; their messages are unchanged, except that an input without a `value` is now told to declare `childPaths` for children.
- Because a container declares `list: true`, a value at `elements` that is not an array is `registry/not-a-list` when its schema lets one object through, where forms dropped it silently. A schema that restricts `elements` to an array reports its own issue, as before.
- In a form, an element without `childPaths` that holds `elements` (also when its schema adds them, with a default say) is an issue at its `elements` key (`Element 'note' declares no child path, so it cannot hold elements.`). Its children are not checked, and its other checks (rules, name, grid, appearance) still run.
- Children are checked as the author wrote them, with the registry's rules. A container schema that drops, renames or resizes `elements`, or defaults it to a list that holds elements, throws `RegistryError` `'schema-breaks-child-path'`, and a transform that reorders the children is ignored: issues and the normalized form keep the authored order. An element whose schema drops or changes its `$type`, or returns something that is not an object, throws `'schema-changes-type'` instead of being a document issue.
- The default `fieldSet` and `arrayElements` contracts, and the elements of Forms React and Forms Radiant that spread them, declare `childPaths` already. A copied shadcn fieldset or array item spreads its contract and needs no change. A custom widget built on `ArrayElementConfigSchema` or `FieldSetConfigSchema` adds `childPaths`. `ElementChildPaths` is exported as a type.

A form's issues are reported in one pass, with the registry's codes. Forms' checks (names, rules, grid, appearance) run on every element whose own schema passed, even when another element in the same container failed, and a node whose own check fails still has its children checked. Within each top-level element, the registry's issues come first, then forms', parent before children, in document order. An element with an issue still counts for grid placement, payload key collisions and the fields a later step's constraint may read.

- A top-level element that is not an object, or has no `$type`, is an issue of that element (`registry/not-an-object` at the element, `registry/missing-type` at its `$type`) beside the issues of every other element, instead of an issue of the whole form that stopped the rest. A cycle is reported at its first repeat.
- An entry of `actions` (the form's or a step's) with no registered `$type`, an empty one included, is that entry's issue, and no longer an issue of the whole form.
- A form issue from the registry has `code` and `params` (`{ received }` for an unregistered `$type`, `{ expected, received }` for `registry/not-accepted`), so an editor can localize it like a schema issue. An issue the forms engine finds itself still has neither.
