# Form engine

Import `validateFormValues`, `resolveParticipation`, `foldFieldParticipation`, `ValidationStep`
and `ValidationElement` from `@schema-engine/forms`. A `ValidationStep` holds elements and can
declare an id and constraints. A `ValidationElement` holds the fields the engine reads for
validation and may contain child elements. The helpers accept these read-only shapes and
normalized form snapshots. With raw shapes, `false` is an answer to `required` even on a checkbox, since only
normalization records an element's `falseIsUnanswered`: pass normalized steps to get it.

- `validateFormValues({ steps, values, registry, debounceScope, names?, exactNames? })` returns issues
  and failures by dotted path. Pass a debounce scope owned by the form. Each call starts with no cached
  answer of an async rule, and calls given one scope share none: a newer call replaces the debounced checks an
  older one waits for, whose fields are then `superseded`, so a server makes a scope for each request. Omit `names` to validate
  every named field that takes part, or pass paths to include them and their descendants. With
  `exactNames`, only matching paths are validated. An empty list validates nothing. Each issue includes
  the rule's type, severity and any authored id and message. A failure is a `FormValidationFailure`
  that names the path and rule when a check could not run.
- `resolveParticipation(steps, values)` returns `{ excluded, skippedSteps, fields }`. It excludes a
  skipped step's fields, hidden or disabled fields and their descendants. It reads constraints in
  order against the values that still take part. A `require` constraint on a container also applies
  to the fields inside it.
- `foldFieldParticipation(fields, path)` combines the field's state with its ancestors. Pass the
  `fields` returned by `resolveParticipation`.

React and Radiant use these helpers through [the form runtime](../runtime/README.md), which owns
wizard navigation, submission and action dispatch.

See [Engine and registrations](https://schema-engine.com/docs/forms/engine) for usage examples.

## Form configuration validation

`validateForm` and `safeValidateForm` share one pipeline (`safeValidateFormConfig` in `lib/validate-form.ts`, which also re-exports the public pieces). The checks it
runs live next to it in `lib/validate-form/`: `step-checks.ts` (unique step ids, through the registry's `repeatedIdentityIssues`, and element ids unique across the form; a step constraint reads only non-row fields of earlier steps, so the first step has none), `constraint-checks.ts` (every element's `constraints` against the constraint schema, whatever its own schema says, and each operator against the kind of value its source field's registration says it holds: a list of values or of records, text, a boolean, or a number; each value against the source field's value schema; and a warning for a source where the form declares no field, an issue at the constraint's `field` under `validateForm(config, { strict: true })`, which also refuses a derivation input that reads no field), `parse-derivations.ts` and `derivation-checks.ts` (the `derivations` of the form, reached only through a registered derivation (`defineDerivation` brings them, so an engine with none refuses every entry in `unregistered-derivations.ts` without them): each entry as a node of the derivation registry, then, once the elements are known, `$from` references, input names, sources, kinds, paths and cycles, with the JSON Schema reading in `derivation-schema.ts` and the cycle search in `derivation-graph.ts`; `source-fields.ts` indexes the fields both this and `constraint-checks.ts` read), `issues.ts` (issue types and path helpers), `validation-error.ts`
(`FormValidationError`; `formatIssuePath` comes from `@schema-engine/registry`), `schema-issues.ts` (schema issues to form issues, including the
closest-union-branch choice), `grid-checks.ts` (named placement, areas, template and `columns: 'tracks'` checks, the last against the engine's layout theme), `parse-elements.ts`
(elements and actions, and rule ids unique per element) and `parse-view.ts` (the view recipe).
`validateForm` throws a `FormValidationError`; `safeValidateForm` returns `{ success: true, data }` or
`{ success: false, issues }` with the same issues. Each issue is `{ message, path }`, the path in config keys
and indexes (`['steps', 0, 'elements', 2, 'grid', 'width']`, `[]` for the whole form), plus `code` and `params`: a schema's or the registry's code, or for a check of forms' own a `forms/` code with the offending data, typed per code by `FormConfigIssueParams` in `issues.ts`, or for a grid, appearance or recipe view issue layout finds, layout's `layout/` code (`LayoutIssueParams`). See
[Form configuration errors](https://schema-engine.com/docs/forms/engine#form-configuration-errors) for the paths each check reports. Registration
checks made at build time (`buildFormEngine`) are not form issues. Forms' own checks of an element (`assertElementDeclarations`) throw a `RegistryError` as well: `'invalid-child-paths'` for a `childPaths` forms does not read (on a static element, more than one path, a key other than `elements`, no `list: true`) and for `containerKind` without `childPaths`, and `'invalid-declaration'` for an element that states no `kind`, an input with neither `value` nor `childPaths`, a container with a `value`, and an appearance axis the layout theme lacks, and `'invalid-bindable'` for a `bindable` key the engine owns (for every registration the engine is built with, derivations or not). A `bindable` key the schema lacks or requires is not an error: it is not bindable. A recipe throws `RegistryError` with `kind: 'Recipe'` and its `$type`. The code is `'invalid-declaration'` for a protocol rule or a slot declaration the engine refuses, including a mismatch with `slotSchemas` or an unknown appearance axis. A slot schema that does not implement Standard Schema uses `'invalid-schema'`. The registries the build creates with `createRegistry` throw a `RegistryError` too (`'invalid-schema'`, `'invalid-child-paths'`, `'duplicate-child-path'`, `'nested-child-path'` and `'duplicate-type'`).

## Requests

`createFormEngine({ fetch?, csrf? })`: `fetch` defaults to the global one, and every request the engine makes goes
through it: the `async` validation rule's, built by the engine's validation registry (`registry.fetch`), and those of
actions, which receive it as `context.fetch`. `engine.fetch` is that function with the CSRF policy applied, and
`engine.getCsrf()` the policy, for a binding that adds a hidden input to a native post. `extend` inherits both. See
[CSRF](../csrf/README.md).

`createFormEngine({ derivationOrigins? })` lists the origins, beside the page's own, that the `fetch` a derivation receives
may reach (`derivations/origin-fetch.ts` wraps `engine.fetch`; the document cannot name an origin). It governs derivations
only, not the `async` rule or actions. Each entry is an http or https origin with no path, query or credentials (a trailing
slash is dropped), checked when the engine is built by the derivation support (so an engine without derivations never loads
the check), and the wrapper sends only the http(s) URL, without credentials, that it checked. `engine.getDerivationOrigins()`
returns the list, and `extend({ derivationOrigins })` adds to the parent's.

## Server use

A server that validates a config it did not write must keep the `async` rule from requesting the author's `url`: give
the engine a `fetch` that allowlists or refuses, or an `async` registration of your own. The
[Server use](https://schema-engine.com/docs/forms/engine#server-use) docs have both, and what a refused request does.

## Submission schema

`FormEngine.submissionSchema(config)` returns the Standard Schema of the values a submission of `config` holds. `submission-schema.ts` reads each leaf's schema from its
registration's `value(element)`, and `lib/submission-shape.ts` supplies the structure, the same walk the container prunes
its submitted values with. A named element whose registration declares no `value` (a static one, or a container with no
children) has no key in the schema, and neither has an object none of whose fields holds a value (the `meta` of a static
named `meta.send`, a named group of only static elements) or an array whose rows hold none (such as one whose only child is static):
the schema drops what a submission puts at that name, as it
drops any key no field declares, and its JSON Schema has no property for it. A submitted list holds between the
bounds of its blocking `minItems` and `maxItems` rules, the ones validation runs (its attributes, which a rule can
tighten but never loosen), and a list outside them is an issue at the list; its JSON Schema says both. A list past its `maxItems` reports that issue alone and no row is read. A list within it reports the issues of its first 50 rows that have one (`MAX_LIST_ISSUES`, no option) and then one at the list that says how many rows were not checked, then reads no further; the issues of a list inside a row count against the list around it. A list of choices (`checkbox-group`, `select` and `combobox` with `multiple`) longer than its enabled options is one issue and none of its items is checked (the schema itself is unchanged, and so is its JSON Schema); another list of items reports its first 50 issues, then one that says how many it did not list. A submission is untrusted input, so neither the work nor the issue list grows with its length, until a list with no `maxItems` holds only valid rows, which cost as many checks as it has rows: bound a list with `maxItems`, and the request size is the rest. `partial` is not limited: it checks the defaults of the form's own config. `validateFormValues` and the form state container hold a list to the same limits, checking rows in order, 200 fields at a time: past `maxItems` only the list's own rules run, and a list with more failing rows than the limit reports `{ type: 'rowsNotReported', params: { count } }` at the list (an error, or a warning when only rows that advise were left out), `count` being the rows it left out. The rows left out are in `skipped` of the outcome, and the container keeps what it knew of them. A list with no value is
the `required` rule's matter, as for any key. `partial` leaves the row count alone, since the form pads a short default
and the user trims a long one. `builder/form-values.ts` (`ValuesOf`) is its type-level twin: it reads the literal config
and the engine's value entries (`TOutputs['values']`), and `defineForm` returns the normalized config carrying the
result. `ValuesOf` types a list as an array of any length. `withJsonSchema(schema)` of `@schema-engine/forms/json-schema` adds a `~standard.jsonSchema` whose `input()` and `output()` throw for a value schema that has no JSON Schema. `validateForm(json, { values })` binds an application schema, which the normalized config carries for the runtime.

## Action context form state

`FormActionContextFormState` has `isValid`, `errors`, `touched` and `submitCount`, all required, and `dirty`, which is
optional: absent means no field is dirty. `errors`,
`touched` and `dirty` are keyed by dotted path (`{ 'address.street': … }`), and the container's snapshot already has
them flat. `buildFormActionContext` takes the engine's `fetch` as an option beside the form state, not inside it.
`touched` feeds only `metadata.userInteractions` and is not on the context an action receives; `dirty` is, as
`context.dirty`: the paths whose value differs from the defaults, whoever wrote it.

The form state carries `isValid`, the container's `snapshot.isValid`: true when no error is recorded for a
path that takes part, in every renderer, and the context passes it on as it is. A renderer without a container
derives it from the errors it has. `form.checkValidity()` validates the current values without
recording errors. It skips fields a `show` or `hide` constraint hides, and
the fields inside a hidden container; a disabled field is still checked, as in a submission.

`submitCount` is the number of submit attempts since the form was last reset,
including attempts that failed validation. An attempt counts once its validation has
failed, or once its submission lifecycle has run, so the triggers of a submission
see the attempts before it. React passes the provider's own `submitCount`, which counts
this way, except that a submission an edit overtook is not counted. Radiant's `se-form-instance` counts its own attempts.

## Schema artifacts and extension

The engine holds no JSON Schema code. The export and the authoring text are functions of `@schema-engine/forms/json-schema`
(`src/json-schema/index.ts`) that take the engine, because a bundler cannot drop a method of a class and Zod's converter is
about a tenth of an engine bundle. `schemaArtifactsOf` (`src/json-schema/engine-schema-artifacts.ts`) builds what they read
(the export schema of each registration, the metadata registry, the form config schema) from the engine's registries on the
first call for an engine and keeps it in a `WeakMap`, so building an engine does none of that work. The submission schema
is a plain validator, and `withJsonSchema` of the same entry adds its `~standard.jsonSchema`, which reads the tree
`createSubmissionSchema` keeps for it (`submissionTreeOf`). What the engine itself needs from a value schema's JSON Schema
(the kind of a constraint's source field, how a native post's text becomes a value, the inputs and outputs of a derivation)
comes from `valueShapeOf` (`lib/value-shape.ts`), which reads a Zod definition directly: `value-shape.test.ts` compares it
with the converter on a corpus of about 80 Zod schemas (Mini and classic, both `io` sides: scalars and their checks, enums and literals, lists, tuples, objects, records, unions, intersections with their fold, wrappers, defaults and transforms), so a change in the converter that matters there fails there. It differs on purpose in one place: the items of a list are read in place where the converter writes a `$ref` to a registered or recursive schema, so such a list is `rows`, as its items are records. A schema outside the corpus is not covered.

A `catalog` passed to `createFormEngine` is a base: the engine copies it, and the export writes
every registration's entry over it, keyed `${componentType}:${$type}`
(`SchemaMetadataCatalog.entryId`). A registration's entry replaces any entry with that
id wholesale, schema, title and description included, and the supplied catalog is not
mutated. `extend` takes the same base again, or an explicit `catalog` passed to `extend`, so custom entries carry over and
added or overridden registrations replace theirs without touching the source engine.
The JSON Schema export reads the schema of every registration kind (element, action, rule, recipe slot) by one rule, `resolveExportSchema` in `lib/export-schema.ts`: a Zod schema through the Zod converter, any other schema that sets `~standard.jsonSchema` as what it returns, and anything else as an open object. Zod comes first because the export composes Zod schemas (closed appearance, rules, the action envelope) before converting them, which classic Zod's own `~standard.jsonSchema` output cannot take part in. `createExportConversion` writes each other schema into the Zod conversion through its `override`, and `createJSONSchemaEmbedder` (from `@schema-engine/registry/json-schema`, which `exportTreeSchema` shares) drops its `$schema`, moves a schema whose `$ref`s point into itself to where they resolve (the document's definitions, or a collection entry of its own) and keeps the catalog annotations a document lists where the schema does not set them. An action's own JSON Schema gets the engine's envelope (`id`, `$type`, `enabled`, `triggers`) added by `composeActionEnvelope` in `lib/exported-action-envelope.ts`, as `withActionEnvelope` adds it to a Zod action. It supports one shape, a plain object schema at the root (`type: 'object'` or `properties`, no `$ref`, `anyOf`, `oneOf`, `allOf`, `not` or `if`, no `$id` of its own, and no keyword that constrains the object as a whole, such as `minProperties` or `propertyNames`, which the entry could not carry), and writes it one way: the root moves, as it is, to the definition `action-arguments` (`definitions` for draft-07, a numbered name when taken), with the references into it rewritten, in its definitions as in the root, and its own definitions left where its references expect them, and the new root holds the envelope keys, a `$ref` to each property of the moved copy, the `required` of both, and the `additionalProperties` and `patternProperties` of the original (as references when they are schemas), so a closed object stays closed and admits the envelope keys. A recursive schema (`next: { $ref: '#' }`) therefore carries the envelope on the entry only. Any other root (a `$ref`, a union, a combinator, a type that is not `object`, an `$id` of its own, a keyword the entry cannot carry) throws a `RegistryError` with code `'action-arguments-not-an-object'` at export, naming the action and what the root is; parsing and dispatching the action are unaffected. A converter that throws for the target lists the schema by its open object and logs a warning. `submissionSchema` reads value schemas by the same rule and embedder.

The subschemas that `BaseFieldSchema` and the form config share (an element's `grid` and one breakpoint of it, the `grid` of the form and a step and one breakpoint of it, and an element's constraint) are registered with ids beside the `validation-rule` union (`SHARED_EXPORT_SCHEMAS` in `build-form-engine.ts`): `grid-item`, `grid-item-breakpoint`, `grid-layout`, `grid-layout-breakpoint` and `constraint`. Zod writes a schema its registry gives an id once, as a definition of the document or an entry of the collection, and a `$ref` wherever it is used, in the form the target takes, so the export is lossless and no element repeats them. An element that declares its own grid schema rather than `BaseFieldSchema`'s is written in place.

With `hoist: 'repeated'` (on `generateFormConfigSchema(engine, ...)`, or in `libraryOptions` of the Standard converters), after the conversion and the child slots, `hoistRepeatedSubschemas` (`lib/hoist-repeated-subschemas.ts`) defines every other subschema the form config document writes more than once, by structure: two subschemas whose JSON is equal, keys in any order, are one definition under the target's keyword, named `<hint>-<hash>` after its content. It is a pass over the written JSON Schema rather than more registry ids, because Zod's registry dedupes by schema identity (and names what it reuses `__schema0` by order of discovery), while most repeats are equal schemas built apart (each element's own option list, each closed appearance); a structural pass catches them whatever schema library wrote them, and a content name does not move when the catalog changes. It never reads data (`const`, `enum`, `default`, `examples`), reuses a definition the document has, and leaves in place a subschema with an identifier or anchor, one inside a resource of its own and one a local pointer reads through. The collection's entries are separate documents and are not passed through it. It is opt-in because a hash name is unreadable and a tool that reads the document by path would follow a `$ref` almost everywhere; the default document keeps only the named definitions: each registration's, `validation-rule` and the five shared subschemas. A `hoist` other than `'repeated'` throws, for the Standard converters too, whose `libraryOptions` are untyped.

The children of a container are typed after the conversion, for every source: `child-slots.ts` finds each container's definition by its catalog id (`element:<$type>`, in the document's definitions or a collection's entries) and calls the registry's `replaceChildSlot` with the union of its `childPaths[0].accepts`, or of every element without one, as `$ref`s the way that output refers to an entry. An element the export cannot read is listed by an open envelope that holds its `elements` as an optional list, so the same step types it, and it is an entry of its own like any other element. A name in `accepts` that no element registers throws `RegistryError` `'unknown-accepted-type'` before any reference is written, and a slot that is nullable or behind a union throws `'unreachable-child-path'`. The engine exposes no Zod object: validation is `validateForm` and `safeValidateForm`, and export is `generateFormConfigSchema(engine)`, `generateJSONSchemaCollection`, `generateActionConfigSchema` and the two Standard JSON Schema getters, which `@schema-engine/forms/json-schema` holds.

`FormEngine` is exported as a type only, so `createFormEngine` is the one way to make an engine and no constructor reaches `EngineRegistries`, which holds the registries. Every registration kind that the export cannot read (element, action, recipe) is listed by an open envelope that is a definition of the document and an entry of the collection, and `generateActionConfigSchema` writes the envelope for an open action. A container declares `list: true` on its child path, so `safeParseTree` reports `registry/not-a-list` for a value that is not an array and `child-slots.ts` types the slot as an array for every source.

A target is a `JSONSchemaTarget` from `@schema-engine/registry`, the Standard JSON Schema names (`'draft-2020-12'`, `'draft-07'`, `'draft-04'`, `'openapi-3.0'`), in every public API. Zod takes the same names, so they reach the Zod converter as they are; the export needs Zod 4.6.6, the floor of the peer range. It is the floor for its fixes, not for one feature of the export: 4.6.6 closes GHSA-mrhx-c7xc-m3w5 (a large array submitted to an array schema could exhaust memory in 4.6.5 and earlier), and 4.6 writes the JSON Schema of chained checks correctly, reports Standard Schema issues faster and writes numeric enum options as numbers, so the converter output the document tests and `value-shape.test.ts` compare is the same on every supported version. The document tests also fail on 4.4.3, which does not write the catalog ids as `$defs` entries. A target outside the set throws before any schema is converted: `generateActionConfigSchema` checks it with `assertJSONSchemaTarget` first (so it throws for an action the engine lacks too), the Standard converters narrow with it before they call a generator, and `generateFormConfigSchema` and `generateJSONSchemaCollection` throw from `createJSONSchemaEmbedder`, which every conversion creates first. A submission supports three of the four and says so; for `'openapi-3.0'`, which has no `const`, it writes the empty values of an optional field and the `false` a required checkbox refuses as an `enum` (`null` as a nullable string, as Zod writes it). A `'draft-04'` export names each collection entry and the form config document by `id`, since Zod writes `$id` for every target and a draft-04 validator ignores it (`generateZodJSONSchemaCollection` moves it, `generateZodJSONSchemaDocument` writes `id`); `startsResource` and `idKeyword` from `@schema-engine/registry/json-schema` read a resource by the target's keyword.
The layout theme (`getLayout()`: grid vocabulary, appearance axes held in a registry, one id and one stylesheet; the catalog and JSON Schema export list each axis and its values, and an element's or recipe slot's `appearance` in the export lists only the axes it declares) is inherited, and is taken as given when the engine was created with a compiled theme. JSON Schema generation uses `StandardJSONSchemaV1`
from `@standard-schema/spec` and keeps the existing forms vendor, schema ids
and input/output documents.

Container registrations declare `childPaths: [{ keys: ['elements'], list: true }]` (forms fixes the key; `createFormEngine` throws for any other
child path, for more than one and for one on a `static` element) and, for rows, `containerKind: 'array'` (`'object'` is the default).
`value` is required exactly when there is no `childPaths`. The element walk of `validateForm` is the registry's `safeParseTree`,
one call per top-level element over an internal lookup that runs each schema without the element's `appearance`, so children are read
as authored with the registry's slot rules (a parent schema that drops, renames, resizes or defaults `elements` to a non-empty list is a
`RegistryError` `'schema-breaks-child-path'`, a reorder is ignored, and `accepts` gives `registry/not-accepted`). A pass over the returned tree
then runs the checks forms adds: reserved names, rules, constraints, grid and appearance, which it reads from the authored node at `ParsedNode.path`.
The pass runs on the tree from either branch of the result (`data` on success, the partial tree's `output` on failure), so one call reports every
issue: the registry's first, then forms' (rules, constraints, name, grid, appearance), parent before children, document order, and a node's children are
checked whether or not it had an issue. Placement, step constraints, constraint sources and the payload check read a retained tree built from the registry's `children`
only (`RetainedElement`), which keeps an element with an issue of its own and cannot hold a cycle or a rejected node; `items` is the clean trees, for
normalization only. The envelope leaves a step's elements and the form's and steps' actions as they arrived (`z.unknown()`), so a top-level element without a `$type` is that
element's `registry/missing-type` issue and a cycle is reported at its first repeat. An
element without `childPaths` that holds `elements` is an issue at its `elements` key; its children are not checked, its other checks still run and its retained config has no `elements`.
Normalization stores the container kind, the registration's `value` declaration (`holdsOwnValue` says whether there is one, `elementValueSchema` builds its schema once per element) and whether it
counts `false` as no answer (`countsFalseAsUnanswered`), on the frozen element without adding JSON keys; the submission shape reads the second, so the form state container, which has
no element registry, drops a static element's posted value as the submission schema does, and value validation checks a field's value against the schema the submission schema composes. The submission schema, which has the engine's registry, reads `falseIsUnanswered` from the registration when the element carries no mark, so a required checkbox refuses `false` in a raw config as in a normalized one. `collectInitialValues`, `createArrayRowDefault`
and `walkNamedElements` detect arrays by the metadata rather than a widget `$type`. A new row
starts from `createArrayRowDefault`: the container's `initialValues` with each child's own
`defaultValue` filling the keys it leaves out (see [CONTEXT.md](../../../../CONTEXT.md#array-rows)). A one-child array whose child is a leaf and whose seeds are not object-shaped
uses scalar item paths (`usesScalarArrayItem`); other arrays join child names
onto each item. Validation expands scalar child rules to each
live item path (`tags.0`, `tags.1`) while keeping the container path (`tags`)
available for container rules. Pass normalized elements to these helpers so
custom array widgets receive the same path and default behavior as built-ins.

## Registration storage

`buildFormEngine` stores elements, recipes, actions and derivations in four read-only
registries from `@schema-engine/registry`, built with `createRegistry`, and validation rules in a
fifth, built with `createRegistry('Validation', ...)` (see `createValidationRegistry`). Each
registry checks the winning registration's Standard Schema once, at build, and throws naming
the offending kind and `$type` (for example `Element 'note' schema must implement
Standard Schema`). Later duplicates replace earlier registrations without a
warning, unless `duplicates: 'error'` is passed: `createFormEngine({ duplicates })` and `extend({ duplicates })`
hand it to the element, recipe, action and derivation registries (`createFormRecipeRegistry` forwards it), which throw
`'duplicate-type'`. The option applies to its call only: the engine does not store it and `extend` does not inherit it,
so under `'error'` `extend` checks the base registrations followed by the new ones. Validation rules are not
checked. A registration overridden later in the list is skipped by the schema, recipe slot and axis checks, but not by
the element declaration checks (`kind`, `childPaths`, `value`, `falseIsUnanswered`, `bindable`), which read every
element listed. The registries and the copies they store are frozen and the registration objects you pass stay
untouched. `extend` builds an engine with registries of its own from this engine's registrations and the new ones. A
`FormEngine` exposes its registries as the readonly properties `elements`, `recipes`, `actions`, `derivations` and
`validations`, which serve renderers and action
dispatch (`new ActionDispatcher(engine.actions)`). Their `all()` and `keys()` return frozen arrays.

The validation registry is built from the built-in rules, then the `validations` of each winning
element in the element registry's order (a replaced `$type` keeps its first position, so for
[A1, B, A2] where all declare the same validation `$type`, B's validation wins), then
`createFormEngine({ validations })`. `FormEngine` keeps the `validations`
option so `extend` rebuilds the registry from it. The per-field-type default rules (`defaultFor`) are
derived from the stored registrations at build, not kept as mutable state.

Validation helpers accept structural, read-only element views as well as normalized
snapshots. Both renderers use these same helpers, the step machine and
step navigator, the submission lifecycle and the context builder. `BuilderActionBaseContext.form` requires
`reset`, `setValue`, `getValue`, `getDerived`, `validate` and `checkValidity` (`retryDerived` is optional); it does not expose renderer methods.

Conditional `require` references participate in the shared validation dependency
index, so changing a controlling value revalidates fields with visible errors.
