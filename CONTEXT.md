# Schema Engine — context

## Core terms

- **Common language.** What Schema Engine is: a small set of rules for describing an interface or a process as a document, which every registry, engine and renderer reads the same way. The person who builds with it owns the vocabulary, and the language does not bend to a library or a framework.
- **Document.** Plain JSON, or YAML that parses to it, that describes an interface or a process by naming registered pieces. It holds no function or class instance, so it can be stored, sent from a server to a client and checked when it arrives.
- **`$type`.** The one key that says what a node is. Elements, action entries, validation rules and constraints carry it, and a registry looks it up.
- **Registration.** The code behind a `$type`: the `$type`, a Standard Schema for a node's configuration and metadata, plus what its domain adds (`render` for a component, `execute` for an action).
- **Registry (code).** A collection of registrations keyed by `$type`, built by `createRegistry` (read-only) or `createMutableRegistry` (mutable). Both give the same read side (`get`, `has`, `all`, `keys`, `size`, `kind`), so either goes wherever a registry is read. A function that finds a registration takes a `NodeLookup` (`get`, optional `kind` and `hint`); one that lists them takes an `ExportLookup` (`all`); a registry of either kind is both. A domain package declares no lookup interface of its own, and an action registry is `createRegistry('Action', [...])`. It is not the **shadcn registry**, which is a set of React source files copied into an app and is a Forms React term only. Never write "registry" bare where the two could be confused.
- **Child path.** Where a registration says a node holds child nodes: `{ keys, accepts?, list? }` in `childPaths`, with `keys` the keys from the node to the slot, `accepts` a closed list of the `$type`s the slot takes (absent: no limit on the `$type`; no role, tag or category decides what a slot takes, and `metadata` decides nothing) and `list: true` saying the slot holds a list, never one node (a value that is not an array is the issue `registry/not-a-list`, the export writes the slot as an array, and the types read it as one). `safeParseTree` walks a document by them and returns the **parsed document**, `tree.data`, whose child paths hold the children's data. When the document has issues, the failure carries the **partial tree** instead: `tree?: PartialNode`, the nodes whose own schema passed, with `output`, `data` (the node's composed data, `undefined` wherever something below it failed: the **parsed document** exists only when there are no issues) and `children` typed as on success, the only way to the children, never a slot of `output`. The parent's schema keeps the slot opaque and declares every child key; `accepts` is the only way to restrict it. `exportTreeSchema` writes the JSON Schema of the same tree, reading each schema through `~standard.jsonSchema` (a schema without one is a `RegistryError`, `'schema-without-json-schema'`; `resolve: () => undefined` lists a node open on purpose) and replacing only the slot of each path by the union of what it accepts (`replaceChildSlot` on `@schema-engine/registry/json-schema` is that step, for code that writes JSON Schema itself). The elements of a form are one such tree: a **container** is an input that declares `childPaths: [{ keys: ['elements'], list: true }]`, the one path forms reads (it fixes the key and requires `list`), and the engine checks each element with `safeParseTree`, so children are read as authored and a parent schema that drops, renames, resizes or defaults `elements` to a non-empty list is a `RegistryError`. The engine's JSON Schema export types each container's `elements` after conversion with `replaceChildSlot`, for every schema library, by the container's `accepts` (every element without it); an `accepts` name no element registers throws `'unknown-accepted-type'` at export.
- **JSON Schema target.** The dialect a JSON Schema is written for, by its Standard JSON Schema name: `'draft-2020-12'`, `'draft-07'`, `'draft-04'` or `'openapi-3.0'` (`JSONSchemaTarget`). The set is closed. Each API takes the subset it can write (`exportTreeSchema`: `'draft-2020-12'` and `'draft-07'`) and throws for any other target before it converts a schema. Zod's older spellings of the two drafts are not targets.
- **Action.** Registered behaviour: a `$type`, a schema for its entry, metadata and an `execute`. Say "action", never "plugin": a plugin is what an app's own plugin system registers in a mutable registry.
- **Action entry.** One object in a workflow: the `$type` of a registered action, an `id`, the action's own arguments and, optionally, `triggers` and `enabled`. An entry that is an array is a group whose members run in parallel. The `id` is unique in the list that is dispatched, a group's members counting in the list around them, since results are reported by it (`actionId`): `parseActions` refuses a repeat as `registry/duplicate-identity` at the later entry's `id`, and `dispatch` rejects an assembled sequence that has one. `parseActions` checks entries, each with `safeParseNode`, the registry's check of one node, and only what it returns can be dispatched.
- **Trigger.** The name of the event that starts a dispatch, such as `submit`. An entry answers it through its own `triggers`, else through the `defaultTriggers` of its registration.
- **Trigger item.** One item of an entry's `triggers` (or of `defaultTriggers`): a trigger name, or `{ trigger, ...options }`. `parseActions` turns each into the object form (`TriggerItem`) and checks its options against the schema the domain gives that trigger in `ParseActionsOptions.triggers`, so an option the trigger does not take is an issue at that option (`[0, 'triggers', 1, 'debounce']`), and a trigger listed twice in one entry is an issue at its second item. The engine owns one option, `debounce` (milliseconds, or `{ wait, maxWait }`), which a trigger takes only when its schema checks it, and never on a member of a group; the rest belong to the domain (in forms, `fields` and `validity`). Say "trigger item" for the item and "option" for one of its keys, never "trigger config".
- **Lane.** The serial queue the runs of one entry wait in. A dispatch passes a lane key (`lane`, `''` by default) and each entry keeps one lane per key: runs in one lane never overlap and start in the order they were asked for, and runs in another lane of the entry, or in another entry's lane, do not wait for them (a sequence still starts its plain entries one after the other). A debounced item keeps its newest pending run per lane, and that run starts in the lane once its wait ends. The form runtime passes the field path as the lane of `field_focus` and `field_commit`, so two fields never wait on each other, and the default lane for every other trigger. A lane exists only while it holds work.
- **Context.** What the caller hands to a dispatch. The dispatcher adds the entry's `config`, the `trigger`, `triggeredBy` and a `signal`.
- **Import path.** Every symbol has one, its owner's: the package that declares it. A package's entries export what the package declares and nothing another package declares, under no other name (`defineRecipeSpec` comes from `@schema-engine/forms/recipes`, `formatIssuePath` from `@schema-engine/registry`, `FORM_ROOT` from `@schema-engine/forms/state-container`). `pnpm build:lib` runs `check:dist-exports` to check ownership and duplicate exports across all package entries. A package that uses another's symbols takes that package as a **peer dependency**, never a regular one (registry for layout, actions, forms and forms-radiant; layout and actions for forms; forms and layout for the renderers), so an install holds one copy of each and `instanceof RegistryError` holds across packages; the error carries no brand, since a package manager reports a broken install.
- **Renderer entries.** The four entries every renderer package exports, with one meaning in each: `.` (what renders a form, for an app author), `/primitives` (what elements, containers and recipes are built from: `FormElement`, `FormElements`, `ChildGrid`, `defineRecipe` and the shell types, for their authors), `/debugger` (the development panel) and `/debugger.css` (its styles). A renderer adds `/hooks`, `/registrations` or `/index.css` only when it has that kind of content (Forms React adds `/hooks`; Forms Radiant adds `/registrations`, `/registrations/lazy` and `/index.css`), importing `/primitives` loads none of the built-in recipes, and an app that never imports `/debugger` ships no debugger. The views inside a renderer, such as Radiant's `FormInstance` and `RecipeRenderer`, are on no entry. Every Radiant entry defines custom elements, so on a server it imports only after `@ecopages/radiant/server/install-ssr-runtime`.
- **Domain.** A job the language is given (forms is the first). It reuses the core and adds its own registrations and rules.
- **Element contract.** A registration without the renderer's part: the `$type`, schema, metadata and what a domain fixes (an element's value declaration or child paths, container kind and appearance axes), but no `render`. A renderer **binds** it (`bindRegistry`), adding only renderer data, and shares the schema by identity with every other renderer of the same contracts.
- **Renderer.** Turns a validated document into output with the registrations of its engine (Forms React, Forms Radiant). It does not own the rules for validating or dispatching.
- **Vocabulary / reference vocabulary.** The components and actions a team registers inside a domain, and the built-in set Schema Engine ships as a starting point to copy and change. Working terms, not final.

## Zod Mini and Standard Schema boundary

The engine uses Zod Mini for its first-party schemas and keeps Standard Schema as the provider-neutral registration boundary:

| Layer                  | Role                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `registry` / `actions` | `StandardSchemaV1` on every `BaseRegistration.schema`                                                   |
| `forms`                | Zod Mini for first-party authoring and JSON Schema export; `~standard.validate` at registration/runtime |
| `forms-react`          | Headless renderer; copied registry widgets bind the element contracts of `forms` to their components    |
| `forms-radiant`        | Radiant widgets that bind the same element contracts, each in its own registration module               |

- **Element contract.** An element registration without the part one renderer adds (`render`, and an input's own `validations`): the `$type`, schema, metadata, value declaration or child paths, container kind and appearance axes.
- **Default element contracts.** The contracts of the 18 default widget `$type`s (for example `input`, `drop-zone`), defined once in `@schema-engine/forms/default-elements` and held in the registry `defaultElementContracts`. Say "default element contracts", not "built-in elements": forms ships no widget, only the contracts.
- **Lazy registration.** A registration whose `render` prints the field and its widget's host by tag and starts a dynamic `import()` of the module that defines the host, so the first load leaves the widgets out (`@schema-engine/forms-radiant/registrations/lazy`, for an app that registers every element; one that knows its elements registers the named ones). It has the `$type`, schema and metadata of the eager registration and the same `render` signature; the host upgrades in place when the module arrives, which is also how a widget a server printed becomes live. A render on a server starts no load: a server awaits `loadLazyElements` first, and a field whose widget is not defined yet is held unavailable, read-only and reported as a `loadPending` native fact that blocks the submit, from the form's bind (and each time the instance is attached again), or from the render that adds it, until the widget upgrades, and again before every validation, submit or step change that validates made in code. It is the path's one native fact, reported with `reportNative` as a control's is: `rui-form` neither reports nor withdraws anything for a control whose element is not defined, so it stands until the widget upgrades and the control's own report takes the path over; a chunk that fails marks the host (`data-load-failed`, outside the `data-se-*` appearance names) and replaces the fact with `loadFailed`, until a retry succeeds. The nine lazy widgets of `lazySchemaFormRegistrations` load as one chunk, so a form that renders one downloads all nine.

A renderer binds only its own part: `forms-radiant` spreads one contract with its `render` beside the component, and each shadcn registry item spreads one into `defineInput`, so each element loads alone: a Radiant app that names a few registrations bundles only those widgets, and `schemaFormRegistrations` is the one value for all of them but `phone-input`, whose widget is copy-in source in the docs because it needs `libphonenumber-js`. `date` and `date-range` exist only in the shadcn registry and keep their schemas there. Custom registrations use the engine contract only (`defineInput`, `BaseFieldSchema`, Standard Schema). Library-shaped keys (drop-zone `accept`) are part of the contract; a renderer that cannot honour one ignores it. The `masked-input` element is for fixed-width codes (card numbers, card expiry, postcodes): its pattern is slots, `\x` escapes and plain separators that are never part of the unmasked value, checked by the contract, which rejects an unescaped `{`, `}`, `[` or `]` and a line break. Both renderers pass one behaviour table (`packages/forms/test/default-elements/masked-input-behaviour.ts`): Forms Radiant masks with Radiant UI's helpers, and the shadcn copy has a small formatter of its own and needs no package.

### Rules

1. **Author** first-party field/action/config schemas with the functional `zod/mini` API. Installing the `zod` package is required to import its `zod/mini` entry point.
2. **Register** the concrete schema. Prefer `defineInput` / `defineStatic` so the render function is checked against schema **output**. Consumer schemas may come from any Standard Schema provider, including Zod, Valibot, and Effect Schema.
3. **Validate** via `~standard.validate` at engine and action boundaries. The registry package wraps the spec call in `safeParseStandardSchema` (import from `@schema-engine/registry`) for callers that prefer a tagged result over a thrown error.
4. **Consumers** may register custom elements with a hand-written Standard Schema — they are not required to install Zod unless they use Zod-authored built-ins.

Form authors supply schema **input** (defaults stay optional). After `defineForm` / `validateForm`, components receive schema **output**. Nested container `elements` are authored against the same engine registrations as top-level fields.

### Proof test

`packages/forms/test/lib/standard-schema-engine.test.ts` registers a native Standard Schema element, builds a FormEngine, and runs `defineForm`. Renderer packages exercise the same registration through `FormRenderer`.

## Logging

`@schema-engine/actions`, `@schema-engine/forms`, `@schema-engine/forms-react` and `@schema-engine/forms-radiant` each log through an internal `logger`: plain `console` calls at `info`, `warn` and `error`, prefixed with the package tag (`[schema-engine/forms]`, and so on). There is no debug level. A diagnostic never carries the values a package passes through (field values, submissions, saved drafts, analytics event data or an action's returned data), and a thrown value that is not an `Error` is never logged.

## Radiant form state

`se-form-instance` creates the form's **form runtime** (below) from the normalized config, the engine's validation
registry and the defaults, and the runtime builds the form's **form state container** (below). The instance hands
the container to its `rui-form` with `connect(container, { formatError, submitHandler, resetHandler })`. `rui-form`
is only the control bridge, typed by Radiant UI's own `FormStateStore` interface: it sends each control's value
(`setValue`), the one `focus(path, { source })` and the one `blur` of each field visit, and native validity
(`reportNative`) into the container and presents what the container
holds, and it ignores its own `mode`, `defaultValues`, `resolver` and field `rules`. Radiant UI's form controls
dispatch the native `input` (the user changed the value) and `change` (the user committed it) on the host, never for
a value set from code, and a custom host announces itself with `announceControlConnect` when it connects, so a field
that registered earlier seeds it. Radiant UI's `rui-field` reads a visit: a move between the controls of a field, into a popup it owns (a portaled select list) or a press of a label whose control takes focus back is no leave (a label bound to no focusable control is one; the select's label focuses its trigger), a window focus loss is none, and `source` is `'program'` only for the focus `rui-form` moves itself (`focusField`, the first error after a failed submit); `se-drop-zone` focuses its file input when the surface is pressed, so a pointer user enters the field. `rui-change` stays only for components that are not form controls. The instance
provides the runtime, whose `container` is the form's state, on `formInstanceContext`, and scoped `FormController` instances read it there (`container`,
`select`, `wizard`, `submission`, `clearSubmission`, `formatIssue`); `formInstanceContext` itself is for a renderer's own blocks and recipes; there is no global active form. A new config, engine or `defaultValues` is a new container; moving the instance keeps it. A new config or engine replaces the last form by the **config change rule** (below), and new `defaultValues` start a fresh form. `rui-form` is connected to the container as it is. Radiant UI's own choice controls hold text, a list of text or a list of numbers where the form holds the value its element declares, so the `select`, `combobox`, `radio`, `checkbox-group` and `slider` elements each wrap their control in a host (`se-select`, `se-combobox`, `se-radio-group`, `se-checkbox-group`, `se-slider`, built on `ControlHost` in `lib/control-host.tsx`) whose `value` is the declared value: the host writes it into the control as the control holds it, maps what the user chose back, and dispatches the native `input` and `change` on itself. `number` has a host of the same kind, `se-number`, around `rui-number-field`. `FormInstanceElement` is internal to the `FormRenderer` view, which feeds it the callbacks through a `ref` (it has no property to assign and the package does not export it): the view's typed props are the one way to receive the submitted values. `registerHostControl` registers every host with `rui-field` in one of two modes: `wraps` (a host around a Radiant UI control, `ControlHost`, not form-associated) and `owns` (a host that renders its own control: the form-associated OTP and masked inputs, and the drop zone, whose file input is the submitted control). Every host carries its own `name`, which the field registers it under, and `se-field` writes the `disabled` attribute on it when the container's state disables its path. The docs copy of the phone input registers its host the same way with Radiant UI's public `registerFieldControl`.
The application gives the engine a `formatIssue` that turns an issue (`type`, `ruleId`, `params`) into
text, and a renderer may override it for its forms (renderer over engine);
without one an issue shows its own `message` and otherwise nothing.
The instance mounts the runtime on connect and unmounts it on disconnect, and keeps only what an element can do: the focus, `rui-form`'s `sync`, the native submit with its CSRF field and the `se-action-*` events. The submission, the steps and every action dispatch are the runtime's, not those of elements that find each other in the document. The app binds the client engine by
assigning `engine` to `se-form-renderer`, before or after it upgrades, and the instance,
array and fields follow the renderer's context, so they catch up with an engine that
arrives or changes later.

## React form state

The lifetime of the form's **form runtime** (below) follows the identity of the normalized form config passed to
`FormRenderer`. Replacing that config (or the engine) starts a new runtime and container that replace the old ones by
the **config change rule** (below), while the `<form>` and its surviving fields stay mounted: the field registry, which
lasts as long as the `<form>`, moves their controls to the new container in the commit that brings it, so a render React
throws away changes nothing. React can hold that commit back, so the runtime first takes over (`takeOver()`) what the user
did since the render. The container is the only form state: the hooks
read it with `useSyncExternalStore` through the engine's pure selectors, so a field re-renders only
for its own value, error or flags. A field binds in one of two modes: `useFormField(config)` is
uncontrolled (the DOM holds what the user types, a keystroke renders nothing, `fieldProps` carries `ref`, `name` and
the change handler and `defaultValue` starts the control; `focusProps` is spread once per field, on the element that holds the field's controls, never nested in another field's, and reports one focus and one blur per visit to the field, moves inside it and into a popup it renders being neither, and so is a window or tab focus loss, which leaves the visit open; a field that unmounts while the container holds its visit tells the container it was left) and `useFormField(config, { controlled: true })` is for a component
that takes only `value` and `onChange(value)`, and renders with its value; that `onChange` writes and then calls the `onChange` option, and does neither while the config is `readOnly` or `disabled`. The runtime's change watch compares the container's
`values`, so a parent render by itself does not call `onChange` or dispatch a `form_change` action. A reset is not a `form_change`: the values it changed reach `onChange` and it fires `form_reset` once.

An issue (a field's, or why a submission failed) shows as the text of the `formatIssue` formatter set on `FormProvider`/`FormRenderer` for one form, else on the engine, else as its own `message`, else as nothing: the rule type is never shown, so a field
can be invalid with no text to show.

Radiant `FormEngineController` subscribes to the nearest ancestor
`formEngineContext` and resolves the active owning render on initial reads.
Renderer-owned field rendering resolves an explicit engine, then
that context, then the engine owning the current render. `se-form-renderer`
publishes a plain engine snapshot on the context. There is no module-level engine
registry or implicit single-engine fallback, so standalone hosts must receive an
engine through a renderer context or an explicit prop.
Constraint resolution belongs to the engine, not to a renderer. A constraint
names a sibling (`accountType`), so its value path depends on where the
declaring element is rendered: inside `contacts.0.email` the sibling is
`contacts.0.accountType`. A dotted name is a path from the root, and a name that
starts with `$.` is anchored at the root (`$.country`), the one way a field in a
group or a row names a top-level field; no field name may have a `$` segment. `resolveConstraintPath` and `evaluateConstraints` own that rule, but only
`resolveParticipation` calls them: a renderer, including a standalone element, asks the container's participation
(or a one-step `resolveParticipation` of the element) and never resolves paths or evaluates constraints itself. A host
that builds its own rule on a form's answers evaluates one condition with `constraintHolds`, the one evaluator the
package exports, which resolves `field` by the same rule. No
operator unwraps a one-element array: a list field is asked with `contains`,
`contains_any` or `contains_all`.

Field references resolve identically for constraints and for validation, and
that is deliberate: `resolveFieldRef` is
the single implementation, and `resolveConstraintPath` is an alias of it. A
validation handler reaches it through the `ValidationContext` its second
argument carries — `resolve`, plus the form's nested `values` and the field's
rendered `fieldPath`. The context is required rather than optional so a renderer
cannot omit it and leave cross-field rules silently passing, which is what
happened while it was optional.

A rule that reads other fields declares them through `dependsOn` on its
registration, and `buildDependencyIndex` inverts those declarations into a
change-to-dependents map over rendered paths. Both renderers re-validate
dependents from that map and both ask `shouldSurfaceDependentError` whether the
result may be shown — touched, or the form submitted. That gate lives in the
engine rather than in each renderer, because the constraint subsystem already
demonstrated what happens when a decision of this class is made twice.
See [the controller contract](./packages/forms-radiant/src/adapters/radiant/controller/README.md).

## Form state container

The **form state container** (`FormStateContainer`, made by `createFormStateContainer` from
`@schema-engine/forms/state-container`) is the only form state, in both renderers. It is called a container, not a
store, because `FormStore` is a class of Radiant UI. It owns the nested value tree and the defaults, field state
(errors, warnings, touched, dirty, pending), the row ids of field arrays, the **native facts**, which paths take
part in validation and the `generation` of `reset()`. Every command is one atomic update and notifies once. Paths
are dotted with the row index in them (`contacts.1.email`), and `FORM_ROOT` (`'__root__'`, exported by that entry) is the form itself.
Reads are pure selectors over its snapshot (`selectFieldState`, `selectValue`), so
React reads them through `useSyncExternalStore` and Radiant through `FormController.select`.

- **Field visit and commit.** The time focus is in a field. A host reports `focus(path, { source })`, `source` being
  `'program'` when the form moved focus itself and `'user'` otherwise, and `blur(path)`. The container keeps the focused
  path and the value at focus; a `focus` of another path ends the visit as `blur` does; a `blur` that ends the visit with a value `dirty` calls different is a **commit**, and
  a visit that ends where it began is none. `subscribeFieldEvents(listener)` publishes `focus` (`path`, `source`) and
  `commit` (`path`, `value`, `previous`, `source`), outside the snapshot. A write that is no visit (`setValue` from
  code, reset, row commands, `sync`, hydration) is never a focus or a commit. There is no blur event: `touched` says a
  field was left. A `focus` or `blur` issued from a listener runs after the delivery it was issued from, on a state
  that is final, and does nothing if its row is gone by then. `getFocusedPath()` is where the open visit is now.
  The form runtime turns them into the **field triggers** `field_focus` and `field_commit`, fired for the whole form and
  never attached to an element, with `field: { path, value, previous, valid, source }` on the action context (`valid` is
  known once a rule pending at the commit settled, through `checkValidity(paths)`, which runs the field's rules once more, silently: an asynchronous rule is called again and a debounced rule's delay applies; it is `undefined` on focus) and the
  field path as the lane. An entry limits them, and `form_change`, with `fields` (dotted paths, `*` for a row index) and
  `validity` (`'any'`, `'valid'` or `'invalid'`); `fields` is applied before any timer, and a commit ends the entry's armed debounce when it arrives, before `validity` is judged. A window or tab focus loss is no leave, and a field that unmounts in a
  visit tells the container it was left.
- **Issue.** What is wrong with a path, as data: `{ type, source, ruleId?, params?, message? }`. `source` is
  `validation`, `native` or `server` (and `submission` for a failure of the form as a whole, which the snapshot never
  holds). An error is an issue plus every issue of its path in `all`: what the server said, then each rule in
  authored order, then the field's **value issue**, then what the browser reported. An error is never inherited by a path below it.
- **Formatter.** The engine writes no text. `FormIssueFormatter = (issue, { path }) => string` is the one seam: the
  form's override, else the engine's `formatIssue`, else `issue.message`, else nothing, and never the rule type.
- **Native fact.** What the browser's `element.validity` says about a control, reported with
  `reportNative(facts)`: evidence no rule of the config produces. The first flag set is its `type`
  (`typeMismatch`, `tooShort`, and so on), and a control made invalid by a script's `setCustomValidity` is a
  `customError` with that text, in both renderers. It is bound to the value it was read for, dropped when
  the value changes, withdrawn with `null`, moved with its row, shown only when validation runs for that path and
  listed after the rules' own errors.
- **Validity.** `snapshot.isValid` is that no error is recorded (it validates nothing and is no reason to disable
  submit), `validate()` records and shows errors, and `checkValidity()` answers for the current values without
  recording any. `submit()` ends `passed` (with `values` and `setServerErrors`), `invalid` or `overtaken`.
- **No form library adapters.** Forms are configured, not coded, so no form library API reaches the user, and an
  adapter would give the same config a different meaning in each library. The integration point is the container's
  public contract and its conformance suite, `formStateContainerConformance` from `@schema-engine/forms/testing`. A
  hand-written form embeds a rendered one through values in and out (`defaultValues`, `onChange`, `onSubmit`) and
  shares no form state with it.

`@schema-engine/forms/server-errors` (`fromProblemDetails`, `fromJsonApiErrors`) turns an RFC 9457 or JSON:API
response into the input of `setServerErrors`, and `@schema-engine/forms/csrf` reads the token of
`createFormEngine({ csrf })`, which the engine's `fetch` sends on a same-origin unsafe request and a Radiant native
post carries as a hidden input.

## Recipes and the resolved view

A **recipe protocol** is the vocabulary a domain gives its recipes: the **slots** it
composes (in order), the **kinds** a recipe can take, and the **rules** that check a
recipe's kind against the slots it declares. `@schema-engine/layout` owns the machinery
that is the same for every domain: the spec, its binding to a render payload, slot
defaults and their merge, and `resolveRecipeView`, which resolves a document's view (below),
with the checks that a slot default parses against its slot schema and that a slot declaring
appearance axes accepts an `appearance` key. A domain declares its
protocol once with `defineRecipeProtocol({ slots, kinds, rules })`, and its specs and
bindings are then typed by it: a slot or kind outside the protocol is a type error, and
the rules run when a spec is defined and, on each winning registration, when the domain's
`Recipe` registry is built (`createRecipeRegistry`). Forms declares `shell | header |
progress | actions` and `single-step | wizard`, with the rules that a single-step recipe
declares no `progress` slot and a wizard recipe declares `actions`; the built-in form
recipes and their slot schemas stay in `@schema-engine/forms`. A kind says how the steps
are shown, not how many there are: a **wizard** recipe shows one step at a time, even when
the form has one (progress at 1 of 1, then the submit), and a **single-step** recipe shows
every step on one page, where the header names the form when more than one step is shown
and one submit submits every step,
so switching `view.$type` between the two kinds needs no change to `steps`.

A form selects a recipe with `view.$type`. `validateForm` writes the **resolved view**
into the normalized config, by calling layout's `resolveRecipeView` for the recipe
the view selects and keeping the form-only rules (the default wizard recipe, how schema
issues are reported). Every slot the recipe declares is present and complete, so
renderers and blocks read it without parsing or defaulting. A slot's keys resolve in
this precedence: the author's config, then the recipe's **slot defaults**
(`slotDefaults` on the spec), then the slot schema's own defaults.

A multi-step form that omits `view` gets the engine's **default wizard recipe**
(`bare-controls`, or `createFormEngine({ defaultWizardRecipe })`) as its resolved view.
Engine build rejects a default that is not a wizard recipe. When the default is not
registered, `validateForm` warns once per form id and the form keeps no view: it shows one step at a
time without chrome, and submit acts as Next before the last step, as in a wizard. `isOnePage` holds
the rule, so the runtime and every renderer agree: only a single-step recipe puts every step on one page.

## Derivations

- **Derivation.** Registered computation of a form document: a `$type`, `schema` (the keys of its entry beside the engine's own), `input` and `output` (Standard Schemas of the resolved inputs and the answer), `metadata`, `async: true` where it answers over time, and a `derive` that returns the answer, or a promise of it when declared `async: true` (`defineDerivation`, registered with `createFormEngine({ derivations })` into the `DerivationRegistry`). It has no forms type. Its entry in the form's `derivations` is `{ $type, id, inputs, ...own keys }`, and `inputs` maps each input name to a field path or to a **derivation reference** (`{ $from, path? }`, the result of another derivation). A synchronous `derive` must be pure; an asynchronous one (never called before mount) gets a `signal` and a `fetch` that reaches only the page's origin and the engine's **derivation origins** (`derivationOrigins`, added to by `extend`), and has one lane (one run at a time, the newest inputs win, an older run aborted and its answer dropped) and a session cache of 32 answers. Say "derivation", never "computed field": it is not a field, holds no value of the form and is never submitted.
- **Held result.** What the engine keeps for a derivation, a `DerivedResult`: `idle` (reason `unmounted`, an asynchronous derivation read before mount; `absent`, an input is `undefined`, `''`, `null` or in a field that takes no part, or `invalid`, `input` refused one, which a dependent of such a result reports too, as an `inputMismatch` issue; or `hidden`, an asynchronous derivation with no settled result for its current inputs, while everything that reads it takes part nowhere) or `pending` with the last `value` while an asynchronous derivation waits for its `debounce` or its request, or `ready` with its `value`, or `error` with its issues and the last `value`; a synchronous derivation is never `pending`. A dependent of a pending result is pending, of an error one `error` with `upstreamFailed`, when its own field inputs are present (with one of them empty it is `idle`, reason `absent`). Derived results are read with `getDerived` (runtime, action) and the debugger, and are not in the runtime snapshot: `runtime.subscribe` notifies when the values change and when an asynchronous answer settles, and a subscriber reads it again. It is computed when read, so a derivation nobody reads is never called, and the same object comes back while its inputs do not change. An `error` stays for the same inputs until `retryDerived` (runtime, action) asks again, or the form is reset or mounted again. A result issue is a `DerivationIssue` (a `FormStateIssue` with a `source` of its own, `'derivation'`, which no form issue has) with a `type` of `inputMismatch`, `outputMismatch`, `derivationFailed` (a throw, a promise without `async: true`, a schema that threw, a response that is not 2xx, a network failure), `originRefused` (an origin the engine does not list, or a redirect that cannot be checked), `pathMissing` or `upstreamFailed`; its `params` never hold a value, and the engine writes no `message` of its own.
- **Bound prop.** A key of an element a document writes as a **derivation reference** (`{ $from, path? }`) where it could write a literal, listed in the registration's `bindable`. A listed key is bindable only when the element's schema can take it: one the schema lacks or requires is not, unless its schema carries a bound fallback (the built-in choice `options`), and a document that binds it is `forms/unbindable-key`. The renderer gives `render` the key resolved from the held result (what the key's schema makes of an absent value until the result has one) and a `derived` map from each bound key to its held result; a literal key has no entry. A value the key's own schema refuses is an `error` (`outputMismatch`) for that element only, and a `path` the answer lacks is `error` (`pathMissing`). `resolveBoundProps` resolves it for both renderers. A derivation no other derivation and no bound element reads is warned of once (`forms/unread-derivation`, an issue under `strict`), and one only bound elements that take part nowhere read (hidden, in a skipped step, in a removed row) has its request aborted and none started, whoever reads it, so a renderer reads without asking who takes part. A bound element has an `id`, so a renderer finds it again.
- **Sensitive element.** An element whose value is a secret: an `input` with `inputType: 'password'`, or any element with `sensitive: true`. The config decides, never the name of a field. `auto_save` does not store its value (unless its entry sets `includeSensitive`) and `gtm_event` never sends it, at any depth, and an action reads the same answer from `context.omitSensitive(values)`. A field a derivation fills from a secret is not marked by that, so its author marks it too.
- **Bound default.** A field's `defaultValue` written as a derivation reference. It needs no `bindable` and no `id`. Normalization moves it out of the element, so no reader takes it for a value. The form holds what the derivation answers as the field's default, and as its value until a write changes the field away from that default (it is then the user's, whatever the derivation answers later, until one changes it back or `reset`; the snapshot lists it in `owned`, which a hydration carries). A field that takes part, that the user has not taken over and that no given value pins always holds the latest one; `reset` restores it, and explicit checks wait for the derivations that write what they check. With `readOnly`, the field always follows and is still submitted. Only a field takes one.
- **Bound choice.** A choice element (`select`, `radio`, `checkbox-group`, `combobox`) whose `options` is a **derivation reference**; `options` is required in a document (a list or a reference) and `bindable`, and reads `[]` until the derivation has a result. The control renders the list the derivation answered, and the form judges the field by the last list its options accepted, waiting for a `pending` result at a check. While the result is `idle`, or before it had a list, every selected value is refused and an empty optional field passes. A choice the list does not hold is kept, never replaced, and refused with `valueMismatch` as a disabled option is. A control finds the option of a value by its text, so a value of another type shows as chosen and is still refused. The static views (submission schema, `formDataValues`, agent tool) know it by type only: text or number, no `enum`. There is no per-option `constraints` key: a derivation already decides which options exist. How a control's choice and the field's value meet is one rule every renderer applies, exported by forms (`findChoiceOption`, `pickChoiceValues`, `hasSettledOptions`, `isSameChoice`). A held value the list does not hold shows as nothing chosen in a single-choice control, and a multiple one keeps it without showing it, until a pick from a `ready` list leaves it out.
- **Derived rule vs derivation.** A **derived rule** (what an element's `derivedRules` returns, see **Derived rule** below) is a validation rule an element derives from its own keys. A derivation is a document-level computation over several fields: it is not a rule, never blocks a field and is not part of validation.

## Form runtime

`createFormRuntime` (`@schema-engine/forms`) is one framework-free instance per rendered form, shared by
every renderer, so no renderer keeps its own copy of the lifecycle. It builds the **container** from the
normalized config, the engine's validation registry and the defaults, and owns what is around it: the
**submission** (`status`, `failures`, `submitCount`), the one lock, `form_mount` (once per runtime, again when an unmount aborted it), `form_unmount`, `form_change` (with the paths it changed, `changed`), `field_focus` and `field_commit` (with the `field` the user visited), `form_reset`, `form_submit_invalid` and `step_invalid` (with the failing paths, `invalid`) and
`onChange` (only when the values change, a reset included), every action dispatch, the wizard's step state and navigation,
the action context and submit as Next. The container owns values, field state, validation, participation
(including skipped steps), the captured submission and `reset()`. The renderer owns the element and its
context, focus, `sync`, the native submit and its events, and passes them in as the runtime's `host`.

Every command (`next`, `back`, `goTo`, `submit`) returns one string of `FormRuntimeOutcome`: `moved`,
`submitted`, `failed`, `invalid`, `overtaken`, `refused`, `busy` or `cancelled`. Why a submission failed is in
`snapshot.submission.failures`, never in the return value: an `onSubmit` that rejects after `setServerErrors` gave the
form itself (`FORM_ROOT`) an issue fails with those issues, each with its own `type`, `params` and `message`, so the
server's words reach the `submission-alert`; an `onSubmit` that rejects without one is `callbackFailed` with the rejection's message. One lock covers navigation and submission, so a
command made while another runs is `busy`. A reset, an unmount or the abort of the `signal` given to `submit` revokes a
command, which checks after every await and is `cancelled`; a signal revokes only the command its own call started, and
not one whose submission is `submitting`.

**Reset rule.** `container.reset()` is the only reset, and there is no `runtime.reset()`: the container's
snapshot carries `generation`, which goes up on every reset, and when it changes the runtime revokes the
command in flight, returns the submission to idle with `submitCount` 0 and the steps to the first, firing no
step trigger but `form_reset`, once. An action's `form.reset`, `useFormContext().reset`, a native reset and
`FormController.container.reset()` therefore reset everything.

**Config change rule.** A form whose config or engine changes while it is in use (a live editor or builder) gets a new
runtime, created with `previous`, the runtime it replaces. A value is kept when the user changed it (its path is dirty)
and the new config has a field at the same path with the same `$type`; a list whose path and `$type` survive keeps its
rows and their ids, its children following the same rule in each row. A removed field is dropped, and a new field, a
field whose `$type` changed, a field the user never changed (so an edited `defaultValue` shows) and a kept value the new
value schema refuses (it could only fail as `valueMismatch`) start from their defaults; a value only the new rules refuse
is kept, for validation to report. Dirty is measured against the new defaults, which `reset()` restores. Touched marks and
every issue start empty, since they were the old rules' verdicts, and the submission starts idle. The current step is
kept when a step with its id survives, with the visited and complete steps that do, else the form starts on its first
step. A field at the same path with the same `$type`, in the same step and the same group or list, keeps its element in both
renderers (`composeElementKeys` names it by its name, not by its position), and a visit that is open in it goes on: no second focus, and leaving it validates and
commits against the value on arrival. Its ids follow the new config: in React a field without an `id` has one the renderer generates, and an `id` that arrives, changes or goes later takes its place on the control, label, description and error at once. When the values changed, `onChange` and one `form_change` report it; `form_mount` runs as for any new runtime.

The **agent tool** (`registerFormAgentTool`, `@schema-engine/forms/agent-tool`) is an experimental, opt-in entry that
offers a rendered form's runtime to a browser agent as a WebMCP tool: its input schema is the form's submission schema,
and its `execute` writes the values into the container as one change and, with `autoSubmit`, calls `runtime.submit()`
with the call's signal; if that submission is given up, it takes back what it wrote and nobody has changed since. No other entry
imports it, and the form config has no key for it.

## Submitted values

The **values** a form submits are typed by its config, and the runtime checks that the type is true.

- **Value declaration.** `value: (config) => StandardSchemaV1` on an input registration: what that element's control
  writes, as a function of the configured element (a select's `options` that are not `disabled` are an enum, an array of it without repeats with `multiple`; a
  rating's `max` is a bound). `falseIsUnanswered: true` beside it says that `false` is no answer to `required`, as on a
  checkbox. `defineInput` requires it and `defineStatic` has none. A static element holds no value, so its `name` is optional (`BaseStaticSchema`), and one without a name is keyed by its `id` for its constraints (`composeParticipationPath`); an element with constraints and neither is refused (`forms/constraints-without-key`). A container (an input that
  declares `childPaths: [{ keys: ['elements'], list: true }]`; `containerKind` may sit beside it, `'object'` being the default) declares none, since its value is its children's, and `createFormEngine` rejects an input that declares neither `value` nor `childPaths`, a container that declares a `value`, a `containerKind` without `childPaths` and a `static` element with `childPaths`. `value` is required exactly when there is no `childPaths`, for a schema of any Standard Schema library, and a schema that declares `elements` without `childPaths` does not compile (`elementsWithoutChildPaths`). `defineInput` and `defineStatic` set a runtime `kind` (`'input'` or `'static'`), the one thing the engine reads to tell the two apart: the element's `metadata.category` is for display and decides nothing, so a static element may have the category `input`, and an input without `value` is rejected whatever its category. A registration written by hand states its `kind`, and `createFormEngine` rejects one that does not. Each registration type has its own `kind` discriminant (elements: `input` | `static`; recipes: `single-step` | `wizard`). A control that writes a value
  its declaration rejects is a bug in the control, fixed in the control.
- **Derived rule.** A validation rule an element derives from its own keys, a `DerivedRule` (`{ rule, attribute,
heldBy }`): a list's `minItems` and `maxItems`, and what an input registration returns from `derivedRules(config)`
  (`number` and `slider`: `min`, `max` and `step`; `input-otp`: its complete-code `minLength`). It is the hard bound,
  merged by `mergeDerivedRules` (see **list bounds**), and an ordinary rule with no text of its own, so the issue
  formatter words it. It checks a typed value before any submission, as the value declaration checks the submitted one
  with the same logic.
- **JSON Schema entry.** `@schema-engine/forms/json-schema`: the export (`generateFormConfigSchema(engine)`,
  `generateActionConfigSchema`, `generateJSONSchemaCollection`, the two Standard getters), the authoring text
  (`getAuthoringInstructions`, `describeViewCatalog`, `describeRecipe`, `getSchemaCatalog`) and `withJsonSchema`, which
  adds `~standard.jsonSchema` to a submission schema (its `input()` and `output()` throw for a value schema that has
  no JSON Schema). They are free functions that take the engine, not methods of it, so an app that only validates and
  renders a form bundles none of Zod's JSON Schema converter; the engine reads a value schema's kind and wire without
  it (`lib/value-shape.ts`).
- **Submission schema.** `engine.submissionSchema(config)` composes the declarations along the rules the container
  submits by (`lib/submission-shape.ts`, one walk for both): dotted names nest, a named container is an object of its
  children, a container of kind `array` is a list of rows, a one-child row is a list of values (unless `initialValues`
  or the child's default is a record, or the child is a container of its own that is not an array, such as a group, which
  makes the rows objects of the array's children), and `payload` keys are added. A key no field declares is not submitted, and neither is one that holds no value: a static
  element, a container with no children or none that holds a value, and an array whose rows hold none. It
  strips what no field declares, and has a `partial` that the runtime checks `defaultValues` against when it is created, and then the values the form starts with (the config's own
  defaults, each field's `defaultValue` and the rows a list starts with, merged under them): a default that does not match its field is dropped at the deepest path the check knows and nowhere above it (a leaf in a group or a cell of a row goes alone, and a row of a list of values keeps its place with `''`, the value a new row holds with no default, so the rows keep their indexes), a refused default is not a value, so the path starts from the next default in rank that matches (a field's own `defaultValue` under a group's that its field refuses, the second of two at one level, the other source's), a warning names each path (a config default once at its template path, `items.a`), and the form renders. `checkStartValues(engine, config, defaults)` is that check: it returns `{ values, dropped, conflicts }`, with config keys (`steps.0.elements.1.defaultValue`) in each conflict, and logs nothing. `collectStartValues` is its `values`, with the warnings written from it, and the Forms Radiant server render starts from it too, so its markup and hydration snapshot hold what the runtime starts with; `collectInitialValues` is the same merge without the check. Among config defaults the outer one wins: a group's record `defaultValue`, a list's own `defaultValue` rows, the rows an outer default gives a list and a list's `initialValues` (for a new row) beat a field's own `defaultValue` for what they give, and the field's own fills only what they leave out, in seeded and added rows alike. That is not a conflict. Of two defaults at the same level (one name with a default in two steps) the first in document order is used, key by key; that is a conflict, listed with the config key of both and warned about, and the config is never refused for it.
- **Absent value.** A hidden or disabled field, a field of a skipped step and a field never written are missing keys. A
  key is required (in the schema and in the type) only when the field has a blocking `required` rule (not a `warning`) and neither it, a
  container around it nor its step has `constraints` or `disabled`. An optional leaf field's empty value (`''` or `null`)
  is submitted as it is, so a PATCH can tell "cleared" from "untouched", and its type allows it. The built-in `submit` action's `FormData` body (`formDataEntries`) cannot carry `null` or an empty list or object, so there a cleared value of that kind is a missing name; telling the two apart needs a JSON body, sent from `onSubmit` or an action of its own. A list or a group has no such value: its empty value is its empty list or object.
- **Value issue.** A field's value declaration runs with its rules, on the same triggers (a blur or commit, a submit,
  and whatever the validation mode makes a check), once none of its rules reports an error, and on the value the
  submission schema reads: an unset value (absent, `''` or `null`) skips it unless the field is required. What it
  refuses is the field's issue `{ type: 'valueMismatch', source: 'validation', params? }`, from the first issue
  the schema reports: a refinement's `params` record (Zod's) is kept and the schema's text is not (it is the schema
  library's or the contract's, in no author's words and one language), so the form's formatter words it, and a
  contract refine (a `masked-input` value that does not fill its mask) shows like a rule's error, with `aria-invalid`
  and focus on an invalid submit. A value a rule refuses is reported once, by the rule (`required` on an empty value, a
  derived bound the value schema also holds). A value schema that throws is not a field issue but a rule that could not
  run, so a submit fails with `validationFailed`. `validateFormValues` runs it too, so a server reports it at the field.
  The engine records each element's declaration when it normalizes it, so an element no engine normalized has none.
- **`valueMismatch`.** After `container.submit()` passes and before the submit actions, the runtime parses the values
  with the submission schema, and then with the application's own if the form was bound to one. Every field already
  passed its value declaration, so what is left is what no field holds: a list or a group whose value has the wrong
  shape, a value schema that is asynchronous, and the application's schema. It is a broken element contract, not a user
  error: the submission fails with a form-level `FormSubmissionIssue` of type `valueMismatch` (`params: { path }`), the
  error is logged and `onSubmit` is not called. A value issue at a field that no rendered control shows (a control that
  renders no error, a broken element contract too) is not moved to form level: the runtime cannot tell whether a control
  shows it, so the submit ends `invalid` and `form_submit_invalid` names the path in `invalid`, which an application
  shows as it shows any field error no control renders.
- **Values type.** `ValuesOf` reads a literal config and the engine's value entries: `engine.defineForm` returns the
  normalized config carrying it, or `FormValues` when the config is not a literal. A JSON config binds the
  application's schema with `engine.validateForm(json, { values })`, and the type is that schema's output. Renderers
  type `onSubmit`, `onAction` and `defaultValues` from the config; `onChange`, `useWatch` and live reads stay
  `FormValues`, since live values hold excluded and unfinished data.

## Wizard navigation

The form runtime owns wizard navigation for every renderer. Steps are keyed by **step id** (config
validation rejects duplicates). The runtime stores only `current`, `visited` and `complete`; a step's
`skipped` and `invalid` flags are derived from the values and the errors, so they cannot go stale. The
snapshot's `steps` lists every step in order with those flags, and **active** steps are those not skipped:
progress, "step 2 of 3" and a stepper count only them.

- `next()` syncs the host, validates the current step's fields, focuses its errors and stays when they fail
  (`invalid`, or `overtaken` when an edit outran the check, which focuses nothing), and otherwise marks the
  step complete and moves to the next active step. On the last active step it is `refused`. It never marks
  the form submitted.
- `back()` never validates and moves to the previous active step.
- `goTo(id)` refuses a skipped or unknown step; going back is always allowed; going forward follows the
  form's **navigation setting**, `navigation: 'linear' | 'free'` (default `'linear'`). Linear reaches only
  visited steps and validates the current step and every active step in between, landing on the first that
  fails; free reaches any active step without validating. `next()` validates in both.
- `submit()` before the last active step acts as `next()` in every renderer (**submit as Next**), so Enter in
  a field of an early step is a Next. On the last active step it runs `container.submit()` (every active step
  takes part), then the actions, then `onSubmit`. When validation fails it moves to the first active step
  with an error, firing the step triggers, and focuses that step's fields; an error about the form itself
  belongs to no step and stays put. After `onSubmit`, a server error that lands on another step moves there
  by the same rule, so it is never invisible. `submitCount` counts submissions that passed or failed
  validation, not a Next. A form whose view is a single-step recipe has every step on one page, so there
  `submit()` submits from any step, every trigger runs the actions of every active step (the action context still names the first step), and an invalid
  submission focuses the fields in error on every step without moving.

`step_leave` fires before the step changes and `step_change` then `step_enter` after it, and only when the
current step changes. **Step actions cannot block a move**, since the step's validation is the guard; their
failures are reported through `onActionResults`.

A step's **step actions** (its `actions`) are active while that step is current: every
trigger dispatches the form's `actions`, then the current step's, and
`collectStepActions` is the single rule, and the ids of the actions in that list are unique: `validateForm` checks the form's `actions` with one step's at a time (with every step's on a single-step recipe, where they all run), and the same id on two wizard steps is allowed. Because `step_leave`
fires while the step being left is current and `step_change` and `step_enter` once the
entered step is, a step's `step_enter` action runs on entering that step and its
`step_leave` action on leaving it, by Next, Back or a jump. Completing the last
step is a submission, not a step trigger: track it with `form_submit_success`.
Steps have no separate enter, leave or validate hooks. The action context carries the current `stepId`; its
`currentStep` is the position among the active steps and `totalSteps` their number.

### Skipped steps

A step takes `constraints` restricted to `show` and `hide`, with the constraint logic of fields. A step its
constraints hide is a **skipped step**: it is passed over by `next` and `back`, refused by `goTo`, hidden from
progress and the stepper, and its
fields take no part, as hidden fields do not: they are not validated, do not block, and are left out of
`checkValidity` and of the submitted values. Their values are kept and come back when the step is shown
again. Config validation allows a step constraint to read only non-row fields of earlier steps, so the first
step has none, the start is deterministic, one step is always active and there is no cycle. If the current
step becomes skipped, the runtime moves back to the nearest active step before it, firing the step triggers,
and never forward without validating.

**Excluded values are absent.** Steps and fields resolve in order (`resolveParticipation`), and the value of a
skipped step, or of a hidden field, counts as absent for every later constraint that reads it. Otherwise a
skipped step still holding `'yes'` would keep a later field shown and required.

## Array rows

A **row default** is the value a new array row starts with, whether the user
adds it or the form seeds it. `createArrayRowDefault` in `@schema-engine/forms`
is the single rule: the container's `initialValues` record, with each named
child's own `defaultValue` filling the keys it leaves out (the outer default wins, as in
`collectStartValues`), child containers recurse, and `''` for a leaf no default reaches. A scalar row (one leaf child,
no object-shaped seed) is that child's default, without `initialValues`. **Seeded rows** come from
`seedArrayRows`: an array without a value starts with `minItems` rows, and at
least one when any descendant declares a `defaultValue`; a supplied array is padded to
`minItems`. `collectInitialValues` applies both to a form's initial values.
Every helper detects arrays by the registration's `containerKind: 'array'`,
never by `$type`, so custom array widgets seed like `arrayElements`.
The **list bounds** are the container's `minItems` and `maxItems` attributes
(`getListBounds`): validation checks them as `minItems` and `maxItems` rules at
the list. The attribute is the hard bound, which no rule loosens: a blocking
rule of the same `$type` that is equal or tighter stands in for it, a looser one
leaves it blocking and is warned about once, and a `warning` rule adds a warning
while the attribute still blocks (`mergeDerivedRules`, the merge for every rule
an element derives from its attributes). The submission schema and its JSON
Schema hold a submitted list to the same bound, and the Radiant renderer's add
and remove buttons follow the attributes. A list with no rows, an empty array or no value, gives no
field inside it a path, so its issues are its own, at the list.
A scalar row may hold `''`, `0` or `false`; both renderers keep it. Errors and
touched state follow their row through every field-array operation, an operation
naming a row that does not exist does nothing, and `remove` removes a repeated
index once.

## Validation issue / issue path

A **validation issue** is one problem `validateForm` found: `{ message, path }`, shaped like a Standard
Schema issue so the YAML layer (`parseYaml`) can point at the line. `path` names the config key the issue is
about, in the keys and indexes the author wrote (`['steps', 0, 'elements', 2, 'grid', 'width']`); an issue
about the whole form has the path `[]`.

- **Authored keys.** A path names what the author wrote, not what a viewport resolves. A cascade check
  (a grid area, a template that changes at a breakpoint) reports the authored key it resolves from, so an
  array `areas` is `['grid', 'areas']` and a breakpoint's template is `['grid', 'areas', 'md']`. Layout
  checks (`checkAppearance`, `resolveRecipeView`, `areaTemplateIssues`, `areaClaimIssues`) return `LayoutIssue`s with paths
  relative to the thing they checked and a `layout/` code; forms lays them under that thing's location and keeps the code.
- **Schema issues.** One a schema reported also carries `code` and `params` (Zod's `too_small`, `minimum`,
  `values` and so on), so an editor can localize a diagnostic without parsing the English `message`. The
  engine's own checks and schema refinements carry a stable `forms/` code and the offending data as `params`
  (`FormConfigIssue`), and layout's a `layout/` code (`LayoutIssue`). A failed union is reported at the key that failed in the branch the
  value was closest to, or at the union when no branch is clearly closest.
- **Ids are decoration.** The `error.message` lines name the id of each element, step or action the path
  passes; `issue.path` and `issue.message` never do.

## Container state

A fieldset or array passes two states to every field inside it, at any depth.
While a container's `require` constraint holds, the fields inside it are
required; the container's own `required` rule does not pass down. A disabled
container, authored or by a constraint, disables them, and a disabled array
disables its add and remove buttons too. All of this is the container's: `resolveParticipation` evaluates every
constraint once, in order, and the snapshot's `participation` (`skippedSteps` and the `fields` states) reaches the
renderers through `selectFieldState(snapshot, path)`, which says `hidden`, `disabled` and `required` with the
ancestors folded in. React's `FormElement` and `useFormField`, Radiant's element hosts and `se-field`, validation
and the runtime all read it, so show, disable and require cannot disagree.
In Radiant, an **element host** is the custom element the renderer prints around an element that is constrained or
bound, or a static whose disabled or required state can change, and there is at most one for each element: `se-element` shows or hides it, and `se-live-element` also renders
it again when what it was given changes. A host has no box (`display: contents`, class `se-grid-contents`), so what
the registration renders is the only box on the grid.

One Radiant gap remains: a container that declares any constraint also passes
its own `required` rule down.

## Layout theme

Grid and appearance live in `@schema-engine/layout`, which knows nothing about
forms, so any container of items can use it. `createLayoutTheme({ grid,
appearance }, { reservedNames })` compiles both into one **layout theme**: one
`id` and one stylesheet (`css`), which sits in one cascade layer (`schema-engine`
unless the `layer` option names another), so a host rule that is unlayered or in a
later layer beats it. Renderers put that id on
the form, grid and item elements as the single `data-se-theme` attribute and
emit the stylesheet with each form: both renderers render an identical self-contained copy with
every form (by design, after the host's stylesheets so its layer order holds, and each form is styled before hydration whatever the render
order, streaming, caching or removal of the others). `themeStyle={false}` on `FormRenderer` renders none, for a host that
ships the sheet itself after its order statement. `createFormEngine` takes
the theme as `layout`, either a compiled theme or inline `{ grid, appearance }`
options; there are no separate `grid` or `appearance` options. Engines built on
one compiled theme share its id and stylesheet, so a form embedded in a page
matches the page, and `engine.extend()` inherits the theme. `reservedNames` is a
compiler input: each domain lists the `data-se-*` attributes its renderers
already write, and an axis cannot reuse one (forms passes
`RENDERER_DATA_ATTRIBUTES`; an engine re-checks a theme compiled elsewhere).

The layout stylesheet knows no domain. It selects `.se-grid`,
`.se-grid-item` and `[data-se-theme]`, plus the classes `gridElement` adds beside
them (`se-grid-hide-<slot>`, `se-subgrid`, `se-grid-container`), and there is no alias for another class.
A renderer adds those two classes beside its own (`se-form-grid se-grid`,
`se-form-field se-grid-item`) on step grids, field hosts and container inner
grids; the forms classes stay as styling hooks. `gridElement(theme, role, config)` is the one writer
of those classes, `data-se-theme` and the inline custom properties (`role` is `container`, `grid`, `item` or
`item-container`), which both renderers and any plain DOM host use.

## Grid theme ownership

Responsive grid layout is pure CSS. The **layout theme** owns the grid
vocabulary — breakpoint thresholds (`sm`…`2xl`), gap tokens (`none | compact |
default | loose | wide`), and the default minimum column width — through the
`grid` half of `layout`. The **form** owns layout intent: `columns`,
`gap`/`gapX`/`gapY` selection, `responsive` entries per breakpoint, and
per-field `grid` placement. Renderers emit the theme-scoped stylesheet
(`data-se-theme` identity) and per-container CSS variables inline during
render, so responsive behavior is media-query driven with no runtime
observers, SSR output is styled before hydration, and two engines with
different themes cannot overwrite each other. Field names must not collide
with `HTMLFormElement` properties in Radiant (e.g. `tagName`, `elements`) —
the form host carries field state keyed by field name. Configured breakpoint
thresholds must preserve named cascade order (`sm ≤ md ≤ lg ≤ xl ≤ 2xl`);
`rem`/`em` lengths are compared at a 16px root. A theme may instead declare `grid.tracks`
(`{ min, gap, counts }`, `min` and `gap` in one unit), from which each breakpoint is derived as
`n * min + (n - 1) * gap` without converting units; it cannot be combined with `breakpoints`, and a grid follows its counts with `columns: 'tracks'`.

The split between the two is strict: **the stylesheet owns behavior** —
neutral defaults, the breakpoint cascade, and the `initial` resets that stop a
nested grid or field inheriting its parent's placement; the cascade is written
once per property over private, theme-scoped gates (the layout README, "The
stylesheet hooks", has the mechanism). **Inline custom properties carry only
values** an author wrote, so an element without a `grid` config emits no style
attribute. `place-*` shorthands are resolved into their axis longhands before
emission rather than declared in CSS, because a shorthand would have to follow
the longhands in the generated rule and would reset them; the split follows the
CSS grammar, so a two-keyword axis value such as `safe center` stays on one
axis.

Named widths are the same mechanism, not a second one. An element's `grid.width`
(`full | three-quarters | two-thirds | half | third | quarter`) and
`grid.offset` (the same names without `full`) resolve to spans and
start lines on 12 tracks and are emitted into the shared `grid-column` slot, so
they inherit the breakpoint cascade (`grid.responsive`) and the inheritance
resets. They are one declaration, so a slot that authors only one of the two
carries the other from the narrower slots, as `columns` and `minColumnWidth` do
for the template. A step whose top-level elements use `width` or `offset` gets
the 12-track template and a `--se-grid-default-column` of `1 / -1` inline from
`getGridVariables`, which the stylesheet resets on every grid and reads as
the fallback of a field's `grid-column`, so a field with no width fills the
row. A grid uses areas, `columns` (and `minColumnWidth`) or widths: validation
rejects both together, a field that sets `width` or `offset` with a raw
`column`, an offset plus width past 12 tracks (counting values carried from
narrower slots). A raw `column` field beside width fields counts the same 12
tracks (`span 2` is a sixth of the row). Raw `column`, `row` and `placeSelf`
remain the escape hatch, and `column: 2` is a grid line, not a span.

Drawn layouts are the same mechanism again. A grid's `areas` (an array of row
strings, or a record per cascade slot) is emitted as a `--se-grid-areas` custom
property of quoted rows, with `--se-grid-template` carrying the track count the
rows draw, one pair per slot the author wrote. The stylesheet reads
`grid-template-areas` through the breakpoint cascade with a `none` fallback and
resets it like any other grid property. A field's `grid.area` is emitted as its
`grid-column` and `grid-row` (a lone name there means that area's start and end
lines), so it rides the shared field table with no new rule. Area names are
ASCII CSS identifiers, which the schema enforces (and the JSON Schema export
carries as a case-explicit pattern): the pattern keeps quotes, `;` and
whitespace out of the quoted template and out of the area value. It does not
sanitize the other authored values that reach `var()`, such as raw `column`/`row`
and gaps, which stay the author's CSS. A step's `grid` replaces the form's grid
for that step (`stepGrid(config, step)` in `form-view.ts` is the one owner of
the rule, used by validation and both renderers), because a template names
specific fields. Validation reads templates and areas
through the same cascade the stylesheet applies and rejects ragged or
non-rectangular templates, an area outside the template at any breakpoint, an
unclaimed template area, `areas` beside `columns`, `minColumnWidth`, `width` or
`offset`, and `area` beside `width`, `offset`, `column` or `row`. Containers take
no `areas`, so `area` on a container's child is rejected.

Containers are grids too. A fieldset, and each array row, lays its direct
children out in an inner `se-form-grid se-grid` carrying the engine's theme id, built
with the same `getGridVariables(undefined, layout.grid, children)` a step uses; a field
host takes its variables from `getGridItemVariables(grid)`.
The grid rule resets `--se-grid-default-column` on every grid and the inner
grid declares its own, so a child's width and default placement come from its
container and never from the step around it. The step's `columns` and a
container's child widths therefore do not conflict; the over-width and raw
column checks apply to every element at any depth.

Two contracts follow from the field rule outranking a component's own class.
Gap tokens (`--se-grid-gap-*`) are never declared on an element — the theme
declares `--se-grid-gap-base-*` and reads the public token with that as the
fallback — so a host's `:root` override still applies. Gap tokens may change by
breakpoint through the theme's `grid.responsive` option, which is breakpoint-major
like a form's own: each entry lists the tokens that change at that width. A ramp
redeclares only the base variable inside the generated media queries, so a form
selecting `gap: 'default'` inherits the rhythm and rhythm stays theme vocabulary
rather than form intent. A host override replaces the token at every width, ramp
included, since the public token is the first `var()` argument.

Per-element rhythm is part of the same mechanism, not a second one. An element's
`grid.marginBlockStart` / `grid.marginBlockEnd` take the same gap tokens and ride
the shared item property table, so they inherit the breakpoint cascade and the
inheritance resets and one system keeps owning the block axis. They apply to any
element that renders a `.se-grid-item` host (`se-form-field se-grid-item`) carrying the engine's theme id —
inputs get it from the field primitive, and a content or decoration element opts
in with `useFieldHost` (React) or `mergeFieldGridHost` (Radiant). An element
without that host ignores its `grid` config entirely. The theme sheet sets no
`display` on an item: responsive `hidden` is a `se-grid-hide-<slot>` class from
`gridElement`, so an item host keeps its own `display` wherever it is shown.

## Appearance axis

An **appearance axis** is one independent dimension of appearance, with 2 to 5 named values. Each value
stands for a set of semantic CSS tokens, which components read; components never read an axis
value. The theme declares the axes (`defineAxis`, held in a read-only registry), a registration
declares which axes it responds to (`appearanceAxes`), and a document picks values that pass down
from the document to a container to an item or slot, a closer pick winning. A good axis:

- is orthogonal to the other axes;
- means the same on every component, so a token names a role (`--se-space`, `--se-shadow`), never a
  component; an idea that fits one component is slot config;
- has a small closed set of named values, because a raw value is a token override;
- controls appearance only, never structure, which is slot config or the grid.

`size` and `surface` are built in. The catalog and the JSON Schema export list each axis and its
values, so `appearance.size` on a form and its steps is an enum in an editor. An element's and a
recipe slot's `appearance` lists only the axes its registration declares, closed, so an undeclared
axis is rejected there as it is by validation. The children of a container element (any input that declares
`childPaths`) are typed in the export by what its `accepts` lists (every element without it), so they get the same
closed `appearance`; a lazy element schema keeps its own `appearance`, which validation still checks.

## Appearance ownership

Named appearance mirrors the grid split. The **layout theme** owns the vocabulary through the
`appearance` half of `layout`: a list of **appearance axes** built with `defineAxis` and stored in a
registry. `builtInAxes` (`size` as `compact | default | comfortable` and `surface` as
`flat | outlined | elevated`) is the default list; a host writes
`appearance: [...builtInAxes, tone]` to add an axis such as `tone`, and an axis listed later with
the same `$type` replaces the earlier one. Each value stands for semantic CSS custom properties
(`--se-space`, `--se-shadow`). The **form** owns intent: a form, a step, a field or a view slot picks a value per axis with
`appearance: { size: 'compact' }`. A renderer never defaults or interprets a pick; it emits it.

Each element registration declares the axes it supports (`appearanceAxes`), and each recipe
spec declares them per slot; the engine build rejects an axis the vocabulary does not declare (`appearanceAxes: { shell: ['size', 'surface'] }`). An axis
that is not declared fails validation naming the axis and the owner, so the same config means
the same thing in every renderer. `validateForm` checks every pick against the vocabulary and the
declarations (an unknown axis, an undeclared axis for that owner, an unknown value), then writes
the **resolved appearance** into the normalized config the way it writes the resolved view: the
form's picks, then the step's, then each containing element's, then the field's own; a view slot
takes the form's picks and then its own. Each owner keeps only the axes it supports. An element without a resolved pick carries no
`appearance` key. An element registration's schema never sees the key; the engine's element lookup runs each schema without it and
writes the resolved pick back (read from the authored node), so a custom element whose schema is strict still supports axes. A recipe slot
schema that declares axes must still accept an `appearance` key so authored configs type-check; the
engine does not pass it to the schema when parsing the view and writes the resolved pick back.

The names of the other `data-se-*` attributes the renderers write (`RENDERER_DATA_ATTRIBUTES`, which includes `theme`) are reserved and cannot be axes; forms passes the list to the layout compiler as `reservedNames`, and a test scans the renderer sources so the list cannot drift.

The pure appearance helpers live in `@schema-engine/layout`: checking a pick against the vocabulary
(`checkAppearance`), merging a parent pick with a child's (`mergeAppearance`), keeping the axes an owner
supports, and producing the attributes (`getAppearanceAttributes`). Walking the form tree is forms' job:
`resolveAppearance` in `lib/resolve-appearance.ts` is the one place the inheritance rule lives, called for
the form, each step, each element and each view slot.

Both renderers emit the resolved selection as `data-se-<axis>="<value>"` on the form element
(the one carrying `className` and `style`: `<form>` in React, `rui-form` in Radiant), the step
element (`data-se-step`), the field host and the slot elements. The token rules are part of the
layout theme's one stylesheet, emitted once per form. Each rule sits inside `:where()`, so it adds no
specificity and an author's `className` always wins; the scope is `data-se-theme`, the layout theme's
id, which sits on the form element and also on every grid and item. A rule reaches the element that
carries the theme and the pick together, or a descendant of the theme's root with no other theme
between, so the nearest theme wins: a form of one engine nested in a grid item of another takes its
own tokens, whichever stylesheet comes later. The same rules are emitted again in one `@scope (theme) to
(other theme)` block, which a browser without `@scope` ignores; they make a theme re-entered below
another theme exact too, and, because scope proximity outranks source order within a layer, a
zero-specificity author rule such as `:where(.x)` in the theme's own layer loses to a token rule in a
browser that has `@scope` (the docs page Layout themes has the details). Shells read
the tokens (`var(--se-space, 1.5rem)`) and keep the look of an unstyled form as the
fallback. The built-in tokens name no host theme: a renderer's fallback is where its host theme
variables belong (Radiant's card reads `var(--se-space, var(--space-6, 1.5rem))`), and the
built-in `size.default` sets its tokens to `initial`, which hands them back to the component's
fallback, so `size: default` looks like no pick in a themed app, also inside a `compact` form. `size` sets a control height the same way (`--se-control-height`, from the hooks `--se-control-height-compact` and `--se-control-height-comfortable`, which an author sets on `:root` or any ancestor, in either renderer; each falls back to a `--se-renderer-*` twin a renderer maps from its theme, then to a neutral value): Radiant maps it onto its `--size-control-md`, the React registry controls that carry `data-se-control` read it through `controls.css`, which an app imports unlayered because a shadcn control's height is a Tailwind utility that outranks every layered rule. What a host's own axis looks like is the host's CSS, keyed on the same attributes. A value
that declares no tokens inherits the surrounding value's tokens through custom-property inheritance,
also from a pick made outside a nested form of another theme, until that form picks a value that
declares those tokens. The DOM contract is the same in
every renderer; the visual effect of a built-in value is not yet: `size` changes a field's font size in
both renderers, and both card shells read the tokens; the hero, split screen, sidebar and stack shells read `--se-space` for their padding and gaps, and the first three declare `size` on their `shell` slot. The `wizard` recipe declares `size` and `surface` on its stack shell, as the card does: the stack stays frameless until its `shell` picks a `surface`, which frames it with the card's border, shadow and background, and `size` sets its padding and gaps but not its 40rem width. The shared field layout is the font size, a text input that fills its field (in React, the shadcn `Input`'s own `w-full`) and the action bar's `align`; the rest of a field's look is renderer styling. A field's `className` is applied to the same field host, the element that carries its `style` and the attributes, in both renderers. The field host that carries the attributes is the
inner `.se-form-field` (the Radiant constraint wrapper around it carries only grid placement).

`maxWidth`, `padding` and `shadowSize` are gone: the `size` and `surface` tokens set the padding, border and shadow, and the card's width is the readable measure `--se-measure`. `contentWidth`, `sideWidth` and
the structural keys (`showDescription`, `orientation`, `labels`, `align`) stay in slot config
because they change layout or content, not appearance. `style` is the escape hatch for what the
vocabulary does not cover and accepts only `--custom-property` keys with string or number values.
