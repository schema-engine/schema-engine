# Form state container

The contract for a form's state container, and its reference implementation. Both renderer bindings run on it, so
the contract is public through the package entries `@schema-engine/forms/state-container`,
`@schema-engine/forms/csrf` and `@schema-engine/forms/server-errors`. Its conformance suite is
`formStateContainerConformance` from `@schema-engine/forms/testing`.

It is called a container, not a store, because `FormStore` is a class of Radiant UI; the engine's interface
is `FormStateContainer`, its factory `createFormStateContainer` and its snapshot `FormStateSnapshot`.

A field whose element binds a prop to a derivation, as a `select` binds its `options`, is checked against what the derivation answered only in the container of a form runtime, which gives `createRuntimeContainer` the value schema to use; one built with `createFormStateContainer` reads the prop as unknown. A check that judged such a field by a list that was replaced before it ended is overtaken.

For a refused native post, pass `serverErrors` with `snapshot` to show field errors from the first render. The container ties each error to the restored values. An edit clears the affected error, and submit or reset clears them all.

## Ownership

| Owns                                                                | Does not own                                                                                                                           |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| The nested value tree and the defaults                              | Submission state: `status`, `failures`, `submitCount`, the lock (the runtime's); the container only captures what `submit()` validated |
| Field state: errors, warnings, touched, dirty, pending, checks      | Control registration: a host bridges a control with `setValue`/`focus`/`blur` and reports its native validity with `reportNative`      |
| Native facts, tied to the value they describe                       | Moving focus and native submit: the host supplies them; the container only keeps which field is in focus                               |
| Row ids of field arrays                                             | Operational status (a service that is down): the runtime's                                                                             |
| Which paths take part in validation, skipped steps included         | Wizard steps, the submission state and every action dispatch: the [runtime](../runtime/README.md)'s                                    |
| The reset, and the `generation` that counts it                      |                                                                                                                                        |
| Field visits: the field in focus, its value at focus and the commit |                                                                                                                                        |
| Atomic updates: one command, one notification                       |                                                                                                                                        |

## Paths and field state

A path is a plain dotted path with the row index in it (`contacts.1.email`) everywhere in the API. The form
itself is `FORM_ROOT` (`'__root__'`), where an error about the form rather than a field is kept. Path segments that start with `__`, and `constructor` and `prototype`, are reserved: a field name with one is rejected when a form config is validated, and the container rejects such paths except `FORM_ROOT`. A field name with a `$` segment, which anchors a reference at the root (`$.country`), or an all-digit segment (`line.0`), which a path reads as a row index, is rejected too; a value may still hold such a key. A write (`setValue`, `blur`) and `setServerErrors` also reject a path that names a row its array does not have, so a write cannot leave holes or rows without an id: rows are made with `fieldArray`. A rejected path throws a `FormPathError` whose `path` is the path and whose `reason` is `'reserved-segment'` or `'missing-row'`, so a caller writing paths it did not author can catch it and answer with a validation result. A tree that comes whole, such as the JSON body a browser posted, goes in with `setValues(values)`: it replaces every value as `setValue` replaces one branch, makes the rows its arrays hold (a server cannot write `rows.0.name` before row 0 exists, and a row-creating `setValue` would leave holes for `rows.5.name`), and returns each key with a reserved segment, at any depth, as a refusal `{ path, reason: 'reserved-segment' }` instead of throwing; the key is not written. A reserved key inside a value written with `setValue` (`{ en: 'x', constructor: 'y' }` into `copy`) is dropped silently, as it is by `submit({ values })` without `strict`; `submit({ strict: true, values })` refuses it as `copy.constructor`. Validation modes are `onSubmit`, `onChange`, `onBlur`, `onTouched` (the first blur, then every change, as in React Hook Form) and `all`.

Internally, what the container's checks recorded, server errors, native facts, touched, validated and failed
marks and pending marks are trees with one node per value (`state-tree.ts`): a node holds the state of its
own path in `self` and the state below it in `children`, an array with one element per row where the value is
an array and a map where it is an object. The kind of children is decided by the shape of the value, not by
how a path segment is spelled.

- A row operation is one splice of `children`, applied to the values and to every tree in the same commit,
  so a row's state travels with it by construction. There is no re-keying and no pruning afterwards.
- `setValue` conforms each tree to the written branch: rows past the end of an array and branches that are
  no longer containers lose their state.
- Row ids (`row-ids.ts`) are a tree of the same shape. They give a row an identity: a field array renders by
  `snapshot.rowIds[path]`, a server render is adopted with the `snapshot` option, and a late validation
  result or a late server answer finds its row by id.

Defaults are cloned (the `defaults` option and `reset(values)`): defaults and live values never share objects.

The snapshot shows this as flat maps by exact path: `errors`, `warnings`, `touched`, `dirty` and `validating`,
with `values`, `rowIds`, `isValid` and, while a field with a bound default has been taken over, `owned` (the paths
of those fields). That is all of it: the defaults are what `reset` restores, and a rule that could not run is logged
or rejected, never kept in the snapshot. A reset also drops the answers the async rules were given, which belong to the
container.

- **Errors are never inherited.** `errors['contacts']` is the array's own error and `errors['contacts.0.email']`
  the row's; both can be present. The error of a field is the entry for exactly its path.
- **An error is an issue with every issue of its path.** Every issue is `{ type, source, ruleId?, params?,
message? }`: `type` is the rule type (`'minLength'`), `'valueMismatch'` for a value the element's value
  declaration refuses, `'rowsNotReported'` at a list that has more rows with an error than a validation reports (`params.count`), the `ValidityState` flag of a native control (`'typeMismatch'`) or the server's code; `ruleId` is the author's stable id of the rule, so two `pattern`
  rules stay apart; `params` is serializable and is what a translation interpolates (`{ minLength: 8 }`, for a rule
  and for a native control alike, named like the constraint); `message` is only the text the author wrote
  on the rule, or what the server or control sent, and may be
  absent: a rule never shows the schema library's generic text, and a `valueMismatch` never carries the value
  declaration's text. `errors[path]`
  is the issue to show with `all`, the full, never empty list: what the server said, then each rule the value
  fails in authored order (whatever order the checks finished in), then what the platform's control reports.
  The shown fields equal `all[0]`, and the same object comes back while none of it changes. A rule reports
  one issue however many checks its schema runs. Each validation registration declares the `params` of
  its rule (`params(rule)`): `minLength`, `maxLength`, `min`, `max`, `step`, `minItems`, `maxItems` and `pattern`
  give the constraint under its native name, `relate` gives only its `assert` and `async` gives nothing, so no url,
  header or field list reaches a snapshot, an action context or a formatter.
- **Text is the host's.** `FormIssueFormatter = (issue, { path }) => string` is the one seam: a binding takes
  one from its host, calls it for the issue to show and for each issue of `all`, and falls back to
  `issue.message`. The action context carries the same `FormStateError`. The formatter also takes a
  `FormSubmissionIssue`, `{ type, source: 'submission', params?, message? }`, for a failure of a submission as a
  whole; the snapshot never holds one.
- **Warnings** have exactly that shape and timing, from rules declared `severity: 'warning'`. They never
  affect `isValid`, `validate` or `checkValidity`, and a path that takes no part has none. A server cannot
  send them yet: that is future work, with no change to the shape.
- **Pending is state.** `validating[path]` lists the paths a check is running for, and it moves with its
  row. A path stays pending only while the latest check that asked for it runs: a check a later check took
  over does not keep it spinning.
- **Touched covers.** A mark on a container covers the fields below it.
- **Dirty** marks the paths whose value differs from the defaults. An array's own mark means its row count
  changed; rows are compared index by index, so appending a row does not make the rows before it dirty.
- **`isValid`** is cheap: no error is recorded right now for a path that takes part. It does not prove the
  form is valid (nothing may have been checked) and does not say whether a retry is allowed. A submit button
  should not be disabled by it: a server error makes it `false`, and only the next attempt clears that.

## Freshness

Every check, whether `validate`, `checkValidity` or one the container starts after a change, records the
scope it covers when it starts: the values it reads, the values its rules depend on (from the dependency
index), the native facts, the exclusions, the reset generation and the rows it names, by row id.

- A result is applied, and `validate()` is `passed`, only if that scope is still current when it
  finishes. Each path is checked on its own: its value, its native fact, the values its rules read and the
  checks that asked for it after.
- An overtaken `validate()` runs once more over the same rows, wherever they are by then: the retry keeps
  the original row anchors and never reads an index again. If the retry is overtaken too, or a row it was
  asked about is gone, it ends `overtaken`, and nothing stale is written. A reset overtakes everything and
  ends `overtaken` without a retry.
- **How a check ended.** `validate()` resolves `{ outcome: 'passed' }`, `{ outcome: 'invalid' }` (the scope was
  current and an error blocks) or `{ outcome: 'overtaken' }` (no verdict: show nothing the user did not cause,
  ask again). They are the outcomes of `submit()` as well, with its `values` and `setServerErrors` on `passed`
  only. `checkValidity()` is a plain boolean: it is never overtaken, because it answers for the state at the call.
- `checkValidity(paths?)` answers, for the whole form or only `paths` and what is below them (`[]` is nothing and passes), for the values, native facts, server errors and exclusions current when it was
  called, and for no later state. It is never retried, and it never mixes those with errors set after. Its
  answer may be out of date when it resolves.
- **How a submission ended.** `submit()` resolves `{ outcome: 'passed', values, setServerErrors }`, `{ outcome: 'invalid' }`
  (the scope was current and an error blocks: show the errors and focus) or `{ outcome: 'overtaken' }` (an
  edit, a row move, a reset, a later submission or a superseded check outran it: no verdict, ask again and show
  nothing the user did not cause). A call that rejects, with a `FormValidationFailure`, is no outcome.
- **What a submission is.** `submit()` clears the server's answer to the last submission, then validates the whole
  form as `validate()` does, with the same freshness and the same single retry over the same rows. `values` are
  exactly the values that passed, frozen, from the run that resolved: an edit during the check followed by a
  retry that passes leaves the edit. No version number is compared and no token is handed out.
- **A strict submission.** `submit({ strict: true })` refuses what a passed submission would drop or replace
  instead of dropping it: it is `{ outcome: 'invalid', refused }`, with one `{ path, reason }` for each key no field
  that holds a value declares (`'undeclared'`, a static element's name too), each value at a path that takes no part
  (`'excluded'`: a hidden or disabled field, a row field a constraint hides, a field of a skipped step) and each
  top-level key the config's `payload` replaces (`'payload'`), nested paths included and nothing below a refused key.
  The fields are validated all the same, so their errors are in the snapshot, and `refused` is empty when only they
  block. A plain `submit()` is unchanged and never carries `refused`. `refused` is read from the values the run
  that decided the outcome validated, so after an edit and a retry it lists the keys of the edited values, whether the
  retry passes or not. Strict compares the values the container holds,
  defaults included, so a server checks a posted body with `submit({ strict: true, values: body })`: `values`
  replaces every value as `setValues` does, in the same update and without the validation a change starts, its keys with a
  reserved segment are refused as `'reserved-segment'` (listed first), and an edit during the check makes it `'overtaken'` rather
  than retried. Each field's value is checked against its value declaration, as any validation checks it, but the shape of a list or a group is the submission schema's to check (`engine.submissionSchema(config)`).

## Native facts

A native fact is what a platform control reports (`{ type, params?, message? }`: the `ValidityState` flag,
the constraint behind it, the control's own text). A host reports it with `reportNative(facts)`, the one
channel for it: a record by path, `null` for a control that reports itself valid or goes away. A single
path is a record of one. Nothing else carries a fact: not `setValue`, not `blur`, and not `validate`,
`checkValidity` or `submit`, which count the facts held.

- A fact binds to the value held now and is stored with it, in the same shaped trees as the rest, so it moves
  with its row. Once the value at its path changes it is dropped, so a write, a programmatic `setValue` too,
  never reuses an old one: a host reports again after it writes a control.
- A fact is an input to validation, not an error. When a check runs for a path, by mode, by a failed check or
  explicitly, its result is the failed rules followed by the fact, so native validity has exactly the timing
  of rules. `validate` and `checkValidity` count the facts of the paths in scope.
- Reporting is no change: nothing becomes dirty or touched, and facts alone never notify, as they are not in the
  snapshot. One call is one commit. It re-validates, in one run, only the paths whose fact changed that were
  validated before, are in a failed scope or have a check in flight, never to start validating a pristine path.
  A fact identical to the one held is a no-op.
- A path no field of the config expands to for the values held (a name no field has, a removed row, anything below a
  scalar) is ignored, so a fact for it can never block a form nothing can fix. A reserved path throws for
  the whole call, before any fact is written.
- A fact stays held until its control withdraws it with `null`, which a host does when the control disconnects.
  A control that is not reporting is not assumed gone. `reset` clears every fact.

## Participation

One rule decides which paths take part, from the config and the current values: `resolveParticipation`
in `engine/value-validation.ts`, which uses `evaluateConstraints`. A step its `show` or `hide` constraints
hide is a **skipped step**, and excludes every field it holds. A field a `show` or `hide` constraint
hides, and a field that is disabled, whether authored (`disabled`) or by a constraint (`disable`, `enable`),
is excluded together with everything below it. An inactive wizard step is not excluded: it is not rendered.
The config's steps carry their `id` and `constraints` for this.

- No rule runs for an excluded path, and nothing recorded for it counts: not a rule error, native fact or
  server error, not for `validate`, `checkValidity` or `isValid`, and not in `errors`, `warnings` or
  `validating`. Pending work for it is dropped. The value is kept, and a submission leaves it out.
- Steps and fields resolve in order, and the value of an excluded path is absent for every later constraint
  that reads it, `require` included.
- The container recomputes the exclusions when the values change. A path that becomes excluded loses what
  the checks recorded for it. A path that takes part again is re-validated when it was checked before (its
  check failed, or a recorded check decided it) and otherwise waits for its normal timing.
- The rule is the engine's, not the container's: `validateFormValues` applies it too.

## Bound defaults

A runtime whose form binds a `defaultValue` to a derivation gives the container hooks through the internals of
`createRuntimeContainer` (`../derivations/bound-defaults.ts`); the container itself knows no derivation. A commit that
changes the values, the defaults or what takes part calls them, and what they write is part of the same notification:
the default of a path, and its value while the user has not taken the field over. Such a write is no edit, so it marks
nothing touched or dirty. The hooks are told of every write from outside before it commits, which is how the `owned` of
the state follows whose each field is; a `write` entry that says `owned` decides it for its field instead.
`reset` tells them the values and the `owned` list it was given before it commits, and commits the list they answer with (the bound-default fields of a stored record that stay the user's; none without one). `validate`, `checkValidity` and `submit` first wait until
nothing they need is still running, asking again after each answer, and end `overtaken` when that is given up or the
form was reset meanwhile. An explicit check that records belongs to the submission or step change of the runtime it started in,
whose signal ends it at once, `overtaken`, with nothing recorded and no field left `validating` for it.

## Reset generation

`reset` is the only way back to the defaults, and any caller may use it, so what lives around the container
cannot be told about it. The snapshot therefore carries `generation`: it starts at 0, is the same in the
server snapshot, and goes up by one on every `reset` (with or without values, even on a pristine form) and on
nothing else. The runtime watches it and, when it changes, revokes its command in flight and returns its
submission and steps to the start.

## Server errors

A host sets `server` errors, which describe the response to one submission, with the `setServerErrors` of the
`'passed'` result of `submit()`.

- `submit()` clears the server's answer to the last submission and captures the submitted values and rows. A
  later `submit()`, and `reset`, supersede it.
- `setServerErrors(errors)` resolves index paths through the submission's rows: an error for the submitted
  `contacts.0.email` lands on that row wherever it is now, and is dropped when the row is gone. It is applied
  only if its target, and the values its path's rules read (from the dependency index), are as they were
  when the submission was captured; a form-level error needs every value unchanged. Once the submission is
  superseded, or a reset came between, the call does nothing. The map replaces the whole answer: one call is one
  complete answer, and `{}` clears it. Paths are checked first: a reserved path (except `FORM_ROOT`) or a row
  the submitted values did not have throws.
- `@schema-engine/forms/server-errors` has `fromProblemDetails` and `fromJsonApiErrors`, which build this input from
  an RFC 9457 or JSON:API response (see its [README](../server-errors/README.md)).
- A path no field declares (for the submitted values) cannot be shown at a field, so its issues move to `FORM_ROOT`,
  keeping `type`, `params` and `message`, after the form's own; the user still sees them. A row or an object that
  holds declared fields is declared. Paths are as they are in the submitted `values`, which leave out the rows that took no part: an index
  counts only the rows that took part, and the container maps it to the form's row through the submission, so a
  server never has to know which rows were left out.
- An error is cleared when its path, a path below it, a path around it (the form included) or a
  value its rules read is edited, because what it described changed.
- A path takes one issue or a list, each `{ type?, params?, message? }`; a missing `type` is `'server'`.
  An issue with only a type still blocks.
- A service that is down is not a field error. It belongs to runtime status (#336); the container has
  nothing for it.

## Validator failures

A rule that cannot run is no field error: it says nothing about the value.

- An invalid rule is rejected when the form config is validated: `ValidationRegistry.check(rule)` finds a
  type nothing registers, options its registration refuses, or a handler that throws, so nothing is skipped silently. `createSchema` throws a
  `ValidationRuleError` for the same.
- A rule that throws while it runs is a `FormValidationFailure` naming the path and the rule, with `reason`
  (`'unavailable'`: the service the rule asks could not answer, or `'error'`: the rule threw) and `cause`.
  `validate()`, `checkValidity()` and `submit()` reject with it, so a submission stops. An automatic check logs
  it and keeps the other rules' results; nothing is recorded in the snapshot, and `isValid` is unaffected.

## Timing, and what a submission carries

- **Timing comes from the config only.** The form config's `validationMode` (`onSubmit`, `onChange`, `onBlur`,
  `onTouched`, `all`) and `reValidateMode` (`onSubmit`, `onChange`, `onBlur`) default to `'onSubmit'` and
  `'onChange'` in the config schema, which normalization applies, so a normalized config always carries both
  and the JSON Schema export lists the defaults. The container takes both from the config it is
  given and has no fallback of its own, so no renderer can differ.
- **The `values` of a passed submission** are the values that passed, without the paths that took no part (disabled, or hidden
  by a `show`/`hide` constraint, and everything inside them) and without any key no field declares (a key of
  `defaultValues` that no element names is not submitted; `payload` is the one way to send extra data, and
  `lib/submission-shape.ts` is the walk the engine's submission schema shares). An element whose registration
  declares no `value`, such as a submit button with a `name`, declares no key, nor does a group or an array of only
  such elements, so a value posted under its name is dropped too; the engine records that fact on each element when
  it normalizes the config, so pass the normalized config. The values also carry the config's `payload`: serializable data
  that always travels with a submission, such as ids or context a hidden input used to carry. The payload is
  never rendered, never a value of the form (not in `snapshot.values`, not dirty) and never validated. A key
  that names a field, or a reserved segment, is rejected when the config is validated. The values are plain
  frozen objects with `Object.prototype`, as `snapshot.values` and the engine's submission schema output are, so a
  key test is `Object.hasOwn(values, key)`: `in` also finds the members of `Object.prototype` (`'toString' in
values` is `true`). No key can reach the prototype, since every path segment that could is reserved.
- **One formatter.** `createFormEngine({ formatIssue })` is the `FormIssueFormatter` both bindings read from
  `engine.getIssueFormatter()`; a renderer or provider may override it for one form.

## Entry point

`@schema-engine/forms/state-container` (`src/state-container/index.ts`) exports the contract types, the factory,
`selectFieldState`, `selectValue`, `toFieldArrayValue`, `toHydration`, `issueText`, `FORM_ROOT`, `FormPathError` and
`FormIssueFormatter`; `FormValidationFailure` comes from `@schema-engine/forms`. The conformance suite is not part of it: it has its own entry, `@schema-engine/forms/testing`.

`createFormStateContainer({ config, registry, defaults?, snapshot?, serverErrors? })` is the whole option
list: the elements, the validation timing and the payload come from the normalized form config.

### Hydration

A server builds a container, renders its state, and serializes the part of the snapshot a client needs:
`toHydration(container.getServerSnapshot())` is `{ values, rowIds }`, plus `owned` when the snapshot has it, all
plain and serializable (opaque values such as files aside). The client passes it back as `snapshot`, with the same `defaults`:

```ts
const client = createFormStateContainer({ config, registry, defaults, snapshot: hydration });
```

The container starts from those values and adopts those row ids, so a row the server rendered keeps its identity,
and the rows the client adds get ids that cannot collide with them. Values and ids come from one object, so there is
no count to compare and no warning: a hydration whose ids do not match its own values (an array with no entry, an
entry for something that is no array, a wrong count, a repeated or non-string id) cannot come from a real snapshot
and throws an `Error`. Fields that differ from `defaults` are dirty, and `reset` restores the
defaults with new row ids. Without `snapshot` the container starts from `defaults`.

## Contract

[types.ts](./types.ts) is the contract: `subscribe`, a stable immutable `getSnapshot`, a stable
`getServerSnapshot`, `subscribeFieldEvents` and the commands `getValue`, `getFocusedPath`, `setValue`, `setValues`, `write`, `focus`, `blur`, `reportNative`, `reset`,
`validate`, `checkValidity`, `submit` and `fieldArray`. No member depends on how it is called.

Reads are pure selectors over the snapshot, memoized per snapshot and path, so they are safe as selectors
for `useSyncExternalStore` or an external store source: `selectFieldState` and `selectValue`
in [selectors.ts](./selectors.ts), and `toFieldArrayValue(rowIds, commands)` in
[field-array.ts](./field-array.ts), which builds the React Hook Form style `FieldArrayValue` both bindings
hand to their widgets, memoized by the commands and the row ids. `fieldArray(path)` returns the same commands
object for a path each time, and a path names a position: `contacts.0.phones` is whatever row is at index 0 now.
A field state (`error`, `warning`, `invalid`, `isTouched`, `isDirty`, `isValidating`) is the same object in
every snapshot while it is unchanged. `selectFields` is an internal helper of the module. A hydration that does not match its own values throws an `Error`:
it is a programming error, nothing to catch and match on.

### Naming, after React Hook Form

| Here                                 | React Hook Form             | Difference                                                                                                                                       |
| ------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `selectFieldState(snapshot, path)`   | `getFieldState`             | `{ error, warning, invalid, isTouched, isDirty, isValidating }`; an error is never inherited                                                     |
| `submit()` and its `setServerErrors` | `setError`/`clearErrors`    | Errors are tied to the submission they answer, resolved to rows and applied only to unchanged targets                                            |
| `reportNative(facts)`                | `shouldUseNativeValidation` | Native validity is reported on its own, is tied to the value, and has the timing of rules                                                        |
| `validate(paths?)`                   | `trigger`                   | Says `passed`, `invalid` or `overtaken`; `checkValidity(paths?)` is the silent one, a boolean for the form or for `paths` and what is below them |
| `snapshot.validating`                | `validatingFields`          | Superseded checks do not keep a path pending                                                                                                     |
| `snapshot.warnings`                  | none                        | A separate, never blocking channel with the shape of errors                                                                                      |
| `fieldArray(path)` and `rowIds`      | `useFieldArray`             | The same operations and `fields` with stable ids; falsy rows are kept, and row state travels with rows                                           |
| `subscribe` and selectors            | `watch`/`useWatch`          | The reader names what it reads through a pure selector; no proxy tracking                                                                        |
| `reset(values?)`                     | `reset`                     | Default values are copied, never aliased with the live values                                                                                    |

### Rules a container must keep

- Unchanged branches keep their references. Opaque values, such as an array of `File` objects, are never
  copied, frozen or diffed, and are compared by reference.
- `setValue` replaces the whole branch, and `setValues` the whole tree.
- `write(entries)` writes several paths as one change, each as `setValue` does, except that an array at the path of a
  list gives it new rows as `fieldArray(path).replace` does. An entry's `owned` says whose a field with a bound default
  is once the change is in, so what a write changed can be put back as it was. `FormRuntime.container` has it; on
  `FormStateContainer` it is optional, for a container written against an earlier release.
- `validate` is `invalid` while any error, from any source, or any native fact, remains at the
  validated paths that take part; `checkValidity` gives the same answer without writing. Writing identical
  errors changes nothing and notifies nobody.
- An explicit `validate` starts re-validation by `reValidateMode` for the paths it covered, whether it passed or
  failed. It marks nothing submitted, so a wizard step, passed or failed, affects only the paths it checked and
  does not surface errors of later steps. The state ends only with
  `reset`, or when a branch write removes the rows it covered. An empty list of paths validates nothing;
  omitting the list validates the form.
- An async result is applied where its fields are now, only while its scope is current (see freshness).
- Ids the container mints are deterministic (walk order of the defaults, one counter per container), so a
  client built from the same defaults matches the server; the `snapshot` option is for a server that rendered
  other state (see Hydration).
- A row operation validates the array's own rules, not its rows, and `reset` gives every row a new id.
- A command notifies subscribers once, including when it starts a validation.
- A listener of `subscribe` or `subscribeFieldEvents` that throws is logged and stops nothing: the other listeners are
  called, a command a listener issued still runs, and `setValue`, `focus`, `blur` and the rest do not throw for it.
- A write over a whole array takes the facts of the rows it removes with it, even for a field that held no value.
- A fact reported while a check of its path is running keeps that check from passing the path.
- A visit commits only when it ends with a value other than the one at its `focus`; a write that is no visit is
  never a focus or a commit, and `getFocusedPath()` follows the visit's row (see Field visits and commits).

The rules are tests: `formStateContainerConformance(createStore, { describe, test })` in [testing/form-state-container-conformance.ts](../testing/form-state-container-conformance.ts),
published as `@schema-engine/forms/testing`, registers them with the `describe` and `test` of the caller's runner (Vitest, Jest, Bun, `node:test`: the suite imports none, its helpers are in [testing/assert.ts](../testing/assert.ts)), with a case for each failure sequence of
the review that motivated freshness, provenance, native facts and participation.
`test/state-container/form-state-container-rules.test.ts` points each rule at a container written to break it,
and two files mock the run tracker and the row anchors to show the late-result cases fail without them.
`test/state-container/form-state-container-interface.test.ts` checks the container against a local copy of
the interface a bridge host needs; it checks the copy, so the host's own declaration has to match it.

## Field visits and commits

The container knows which field the user is in. A host reports `focus(path, { source })` when focus enters a field
(`source` is `'program'` when the form moved focus itself, to the first error, for `setFocus` or into a row it just
added, and `'user'` otherwise) and `blur(path)` when it leaves. The container keeps the focused path and the value
the field held then, and `blur` compares that value with the one now by the comparison `dirty` makes: a different
value is a **commit**, the same value (a list put back, a text typed and deleted) is none. `subscribeFieldEvents(listener)`
publishes `{ type: 'focus', path, source }` and `{ type: 'commit', path, value, previous, source }`, so a runtime
reacts without comparing snapshots. They are not state: `getSnapshot` and `subscribe` never see them, `focus`
changes no state except that it ends the visit before it, and a commit is published after the blur has marked the path touched and started its validation (an async rule may still be running).

A write that is not a visit is never an event: `setValue` from code, `setValues`, a reset, a row operation, `sync` and hydration.
A reset or row operation inside a visit starts the visit over from the value it left: a row operation on the array
that holds the visit's path moves the visit with its row, and a reset, row operation or write (`setValue`, `setValues`,
`submit({ values })`) that leaves no row for it ends it, with no commit. Focusing a second path
ends the first visit exactly as its `blur` does (touched, validation started as the mode says, then its commit). A `setValue` inside a visit is the visit's, whoever
wrote it. There is no event for a blur alone: a visit that ends where it began is no commit, and `touched` is the
state that says a field was left. `getFocusedPath()` is where the open visit is now, or none, so a host that mirrors the visit learns that a reset, a row operation or a write that removed its row ended it. The container of a new config starts in the visit the replaced one had open, with no `focus` event, when the field survives (`runtime/carry-visit.ts`).

A command finishes its whole state change, the visit included, before it notifies anyone: the snapshot subscribers
and then the field events hear a state that is final. A `blur` closes the visit and captures its commit first, so a
subscriber that resets or writes when it sees the path touched cannot erase the commit. A `focus` or `blur` a listener issues, of either kind, is a new
command that runs once the delivery it was issued from is over, so a visit that was published stays the open one until
it ends the usual way, and a `focus` a commit listener makes comes after the `focus` of the same command. Until it runs, the command
follows its row as the open visit does: a row operation on its array moves its path with the row, and removing the row
(a row command, a reset or a write) drops it, so it never lands on the row that took the index. It is checked again when it
runs, and again after the implicit blur of the previous field, whose notifications can remove the row: a `focus` of a
row that is gone ends the previous visit and opens none.

## Reference container

`createFormStateContainer(options)` implements the contract with no framework. Validation goes through
`planFormValidation` and `runValidationPlan`, which return what each rule reported by dotted path, with one
debounce scope for recorded validation and one for `checkValidity`; a row operation names the array exactly
(`exactNames`), so its rows are not validated. Dependents of a changed value are found with
`buildDependencyIndex` by comparing the values at every watched path, so a write to a parent such as
`address` re-validates a rule that reads `address.country`; the index keeps each rule's references as
authored, and a late result resolves them against the dependent's path as it was and as it is, so a sibling
reference follows its row and an absolute one stays where it is. The dependency index is cached per container
and rebuilt only when the row count of any array, nested ones included, changes. Values are null-prototype
maps inside and frozen plain records in the snapshot.

### Modules

`create-form-state-container.ts` holds the one state and the commands that replace it. Each part around it is given
only what it reads and writes.

| Module                    | What it does, and what it gets of the container                                                                                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `container-state.ts`      | The state: the values and what is held of each field.                                                                                                                                                                                |
| `validation-run.ts`       | One check from start to outcome. Reads the state (`ValidatedForm`), commits only the pending marks, the findings and the failed and validated marks, and owns the abort signals, the run tracker and the debounce and answer caches. |
| `run-freshness.ts`        | Which results of a finished check still hold, from the state it started with and the state it ended in. Pure.                                                                                                                        |
| `stale-results.ts`        | Which check asked for a path last.                                                                                                                                                                                                   |
| `validation-triggers.ts`  | Which paths a change checks, by the validation modes and dependencies.                                                                                                                                                               |
| `state-changes.ts`        | What a write, a row operation or a native fact changes in a state. Pure.                                                                                                                                                             |
| `snapshot-view.ts`        | The snapshot a state reads as, keeping unchanged parts the same objects.                                                                                                                                                             |
| `config-view.ts`          | What the config says of the values: who takes part, the paths its fields declare and the dependency index, each kept while unchanged.                                                                                                |
| `field-visits.ts`         | `focus`, `blur`, field events and the commands that wait for a delivery to end. Reads the values, touches a path.                                                                                                                    |
| `field-array-commands.ts` | The `fieldArray` commands over the rows of a path.                                                                                                                                                                                   |
| `server-answers.ts`       | A server's errors, placed where their fields are now.                                                                                                                                                                                |
| `row-paths.ts`            | Which paths a command may name, and where a row operation moves one.                                                                                                                                                                 |
