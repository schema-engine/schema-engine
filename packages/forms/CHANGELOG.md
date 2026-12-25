# @schema-engine/forms

## 0.12.1

### Patch Changes

- Updated dependencies []:
    - @schema-engine/actions@0.12.1
    - @schema-engine/layout@0.12.1
    - @schema-engine/registry@0.12.1

## 0.12.0

### Minor Changes

- A form that gets a new config keeps the element of every field that is still in the same step and group, so the visitor keeps the focus, the caret and an open popup, and leaving the field still validates and commits it. In React the form no longer remounts, so an effect of an element or of a child of `FormRenderer` does not run again for each config: list what it reads in its dependencies, such as the runtime, or give `FormRenderer` a `key` for a fresh form. `@schema-engine/forms` adds `composeElementKeys` and the runtime's `takeOver()` for renderers and deprecates `composeElementKey`. ([#786](https://github.com/schema-engine/schema-engine/pull/786))

### Patch Changes

- Updated dependencies []:
    - @schema-engine/actions@0.12.0
    - @schema-engine/layout@0.12.0
    - @schema-engine/registry@0.12.0

## 0.11.0

### Minor Changes

- `@schema-engine/forms/browser` exports `focusStep(root, stepId)`, which moves focus to the step a form has moved to. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- The attribute names reserved from appearance axes follow Radiant's element hosts: `element-path`, `element-id` and `element-overlay` replace `constraint-field`, `bound-id` and `bound-overlay`. ([#779](https://github.com/schema-engine/schema-engine/pull/779))

### Patch Changes

- An async rule in the `string`, `date` or `number` category is now asked once per validation and keeps the `params` of its answer ([#765](https://github.com/schema-engine/schema-engine/issues/765)). A Zod schema with an asynchronous check no longer starts it twice each time it is validated, which left an unhandled rejection that could end a Node server. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- Answers of async rules now belong to one form: a runtime keeps them until `reset` and each `validateFormValues` call starts empty, so users of one server no longer share them; code that builds its own validation context can pass a `Map` as `answerCache`. A custom async rule no longer gives one file's, set's or date's answer to another, and an overtaken check never replaces a newer answer. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- A derived result read inside a Suspense boundary that hydrates after the form mounted no longer causes a hydration mismatch. The runtime gains `getServerDerived(id)`, the result as it was before mount, for a renderer's server snapshot. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- Submitting a form is faster, several times so at a few hundred fields. A rule's `signal` is no longer aborted by a newer check of its field once its own check has finished. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- An error thrown by a listener of the runtime or the state container, or by `onChange`, is now logged instead of thrown, so it no longer keeps other listeners from hearing, leaves a validation waiting for a derived answer or surfaces as an unhandled rejection. `setValue`, `focus`, `blur` and the other commands no longer throw it. `formStateContainerConformance` now checks this, so a state container of your own has to do the same. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- `runtime.retryDerived(id)`, and `context.form.retryDerived(id)` in an action, ask a failed derivation again while keeping what the user typed, so a form can offer "Try again". ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- Updated dependencies [[`93d89e3`](https://github.com/schema-engine/schema-engine/commit/93d89e311e284a2c1c69929f63ad9890f867823c), [`acf766a`](https://github.com/schema-engine/schema-engine/commit/acf766a72b44a8116d5f67e59614ac29b50a6c81)]:
    - @schema-engine/registry@0.11.0
    - @schema-engine/layout@0.11.0
    - @schema-engine/actions@0.11.0

## 0.10.0

### Minor Changes

- `createAsyncRuleHandler` checks can read other fields: the check's context has `dependsOn`, the current value of each reference the registration declares through `dependsOn`. The answer cache is keyed by those values too, so an answer for one country is never served for another; a dependency that is not plain JSON data makes the check always ask. A refusal can answer `{ valid: false, params }`, which reach the issue after the registration's own `params` so a formatter can localize a sub-case. `ValidationContext` has an optional `dependsOn`, set by the registry. ([#750](https://github.com/schema-engine/schema-engine/pull/750))
- `auto_save` and `gtm_event` now decide what is secret from the form config, not from key names: an element with `inputType: 'password'`, or any element with the new `sensitive: true` key, is never sent by `gtm_event` and not stored by `auto_save` (unless its entry sets `includeSensitive`), at any depth (groups, dotted names, rows of a list), and a custom action gets the same answer from `context.omitSensitive(values)`. Breaking: `GTMTracker.pushFormEvent` is removed, since it had no config to decide from; use the `gtm_event` action, or `GTMTracker.push` with values you chose. To upgrade, add `sensitive: true` to each element that held a secret under a name with `password`, `secret` or `token` (such a name is no longer dropped, so `tokenCount` is saved now), and give a hand-built action context an `omitSensitive` function (a hand-built runtime or action context also needs `getDerived` and `container.write`, see the closed config keys and state container changes). Check: search your code for `pushFormEvent`, and your configs for fields named like those that are not password inputs. ([#751](https://github.com/schema-engine/schema-engine/pull/751))
- A list past its `maxItems` now reports that one issue and reads no row, a list within it reports the issues of its first 50 rows that have an error and then one `rowsNotReported` issue that says how many were left out, and a list of choices longer than its options is one issue, in the submission schema and in `validateFormValues`, so a very large submission cannot exhaust memory with one issue per row. The form state container keeps what it knew of the rows `validateFormValues` leaves out (`skipped` in its outcome). Word the new `rowsNotReported` issue (`params.count`, the rows left out) in your `formatIssue`; a list with many failing rows now reports fewer row issues than before, so a test that counts them changes. Check: search your code for a `formatIssue` and for code that reads the issues of a long list, and handle `rowsNotReported` and `skipped`. ([#757](https://github.com/schema-engine/schema-engine/pull/757))
- Actions read `dirty` on their context: the dotted paths whose value differs from the defaults, including values an action wrote, shared by every action of a trigger. It is a plain record, so read a path by its own key (`context.dirty?.[path] === true`). ([#696](https://github.com/schema-engine/schema-engine/pull/696))
- The agent tool now fills the form as one change and no longer writes a `readOnly` field, which the submission JSON Schema now marks `readOnly`. A call cancelled while the form is checked stops the submission it started and takes back only what nobody changed since; one cancelled after the submit actions started runs to its end and takes nothing back. ([#729](https://github.com/schema-engine/schema-engine/pull/729))
- A field's `defaultValue` may be bound to a derivation: the field follows the result until the user changes it, `reset` restores the latest one, and the snapshot and `toHydration` list the fields the user took over in `owned`. ([#720](https://github.com/schema-engine/schema-engine/pull/720))
- Breaking: the `options` of `select`, `radio`, `checkbox-group` and `combobox` may now be bound to a derivation (`{ $from }`, read as `[]` until it answers) instead of a list, and a document still writes one or the other: a choice the new list lacks is kept and refused as `valueMismatch` until the user chooses again, and the submission schema, `FormData` decoding and agent tool check a bound choice by type only. `render` of these elements now takes `derived`, so pass `derived: {}` where you call it yourself. A `defineInput` result no longer fits `InputRegistration<'select', S>` when assigned later: annotate the variable that receives the call instead. Check: search your code for calls of `render` of a `select`, `radio`, `checkbox-group` or `combobox` registration and pass `derived: {}`, and for a `defineInput` result assigned to a variable typed `InputRegistration<'select', S>`. ([#718](https://github.com/schema-engine/schema-engine/pull/718))
- An element may bind a prop to a derivation: list it in `bindable` on `defineStatic` or `defineInput`, write `{ $from, path? }` where the document takes a literal, and `render` receives the resolved prop plus a `derived` map of its result (`resolveBoundProps` does the same in a renderer of your own). `RegistryError` has a new code, `invalid-bindable`, and `bound-id` and `bound-overlay` are now reserved appearance axis names. ([#715](https://github.com/schema-engine/schema-engine/pull/715))
- Breaking: a key at the root of a form or in a step that the form does not declare is now the issue `forms/unknown-root-key` or `forms/unknown-step-key` instead of being dropped, and the JSON Schema export closes both with `additionalProperties: false`: move what you keep in a form beside it. `getDerived` is now required on `FormRuntime` and on the `form` of an action context, so a runtime or a test context written by hand supplies it (`() => undefined` when nothing reads a derivation); the same hand-built runtime or action context also needs `container.write` (see the state container change) and `omitSensitive` (see the `auto_save` and `gtm_event` change). Check: run `validateForm` over each stored config for `forms/unknown-root-key` and `forms/unknown-step-key`, and add `getDerived` to every hand-built `FormRuntime` and action context. ([#740](https://github.com/schema-engine/schema-engine/pull/740))
- Breaking: the state container has `write(entries)`, which writes several paths as one change. It is optional on `FormStateContainer`, but `runtime.container` always has it, so a hand-built or mocked `FormRuntime` must now add it to its `container`; the same hand-built runtime also needs `getDerived` (see the closed config keys change), and a hand-built action context `omitSensitive` (see the `auto_save` and `gtm_event` change). Check: search your code and tests for a hand-built or mocked `FormRuntime` and add `write` to its `container`. ([#724](https://github.com/schema-engine/schema-engine/pull/724))
- Forms can compute content from their fields: `defineDerivation` registers a function of named inputs with `createFormEngine({ derivations })`, a form lists entries in `derivations`, and `runtime.getDerived(id)` (`context.form.getDerived` in an action) reads each result. A derivation declared `async: true` may answer with a promise and be debounced, and its `fetch` reaches only the page's origin and the engine's `derivationOrigins`; `validateForm` checks references, `runDerivation` in `@schema-engine/forms/testing` runs one as the engine does, and both debuggers show each status (`showDerived`). ([#704](https://github.com/schema-engine/schema-engine/pull/704))
- Breaking: the JSON Schema export and the authoring text move off `FormEngine` into functions of the new entry `@schema-engine/forms/json-schema`, so an app that only validates and renders a form no longer bundles Zod's JSON Schema converter (the `createFormEngine` bundle is 22 percent smaller, the React app 14 percent, the Radiant app 7 percent). Call `generateFormConfigSchema`, `generateActionConfigSchema`, `generateJSONSchemaCollection`, `getFormConfigStandardSchema`, `getActionConfigStandardSchema`, `getSchemaCatalog`, `describeRecipe`, `describeViewCatalog` and `getAuthoringInstructions` from there with the engine as the first argument, and wrap a `submissionSchema(config)` whose `~standard.jsonSchema` you read in `withJsonSchema(...)`: `SubmissionSchema` no longer extends `StandardJSONSchemaV1`, so passing it to a parameter typed as one stops compiling, and plain JavaScript gets a `TypeError` from the library that reads `jsonSchema`. The `FormConfigSchemaHoist` type leaves the root entry for `@schema-engine/forms/json-schema`. The engine reads a value schema's kind without the converter, which reads a list whose items are a registered or recursive record schema as `rows`, not as a list of values. Check: search your code for `.generateFormConfigSchema(`, `.generateActionConfigSchema(`, `.generateJSONSchemaCollection(`, `.getFormConfigStandardSchema(`, `.getActionConfigStandardSchema(`, `.getSchemaCatalog(`, `.describeRecipe(`, `.describeViewCatalog(` and `.getAuthoringInstructions(` on an engine, for reads of `~standard.jsonSchema` on a `submissionSchema(config)` result, for a `SubmissionSchema` passed as a `StandardJSONSchemaV1`, and for `FormConfigSchemaHoist` imported from the root. ([#752](https://github.com/schema-engine/schema-engine/pull/752))
- A stored record loads with the bound defaults its user wrote by hand still theirs: `createFormRuntime` takes `owned` and `reset(values, { owned })` (also through `useFormContext().reset`) takes the same list, as the `owned` of a snapshot gives it. `@schema-engine/forms-react` adds `useDerived(id)`, a hook for the result of a derivation outside a bound prop, which the form debugger now uses. ([#741](https://github.com/schema-engine/schema-engine/pull/741))
- `runtime.submit({ signal })` gives up the command that call started when the signal aborts, and ends `cancelled` at once; a submission whose actions started runs to its end. ([#724](https://github.com/schema-engine/schema-engine/pull/724))
- A validation check has an optional `signal` that aborts when a newer check of the field replaces it, when the form resets and when the runtime unmounts, and a rule's `fetch` is bound to it. `createAsyncRuleHandler` builds a custom async rule with the built-in rule's debounce and answer cache, and an `onUnavailable` policy of `'block'` or `'pass'`. `engine.validateElement` refuses a `defaultValue` reference on an engine with no derivation registered, as `validateForm` does, and takes the ids of the derivations the field will be used with so a reference to another id is refused too. The signal is made only when a rule reads it, so a form with only synchronous rules does not need `AbortSignal.any`. ([#742](https://github.com/schema-engine/schema-engine/pull/742))
- `findChoiceOption`, `pickChoiceValues`, `hasSettledOptions` and `isSameChoice` are exported: the rule every renderer uses to match a choice widget to the values its options declare. A pick in a multiple choice now drops a held value that no enabled option holds, which the form already refused, once the list is settled (a list still on its way or failed keeps it). ([#723](https://github.com/schema-engine/schema-engine/pull/723))
- A wizard keeps keyboard focus when the step changes: after Next, Previous or a jump, both renderers focus the new step's container, announced by its title, instead of dropping focus to the page. The runtime host gains an optional `focusStep(id)`, and each step carries `data-se-step-title`. Focus moves only when it is on the page body or in the form outside the new step. ([#753](https://github.com/schema-engine/schema-engine/pull/753))
- Peer range change: the `zod` peer of these packages is now `^4.6.6` (was `^4.5.0`). Update zod to 4.6.6 or later: 4.6.5 and earlier let a large array submitted to an array schema exhaust memory (GHSA-mrhx-c7xc-m3w5), and 4.6 also fixes the JSON Schema output of chained checks. Check: `npm ls zod` (or `pnpm why zod`) lists no version below 4.6.6. ([#756](https://github.com/schema-engine/schema-engine/pull/756))

### Patch Changes

- The shipped agent skills and the registry README are corrected against the code: install commands list every peer dependency, and signatures, issue codes and behaviour statements match the packages. ([#721](https://github.com/schema-engine/schema-engine/pull/721))
- Docs: the actions page says where a server check belongs (a validation rule, or `onSubmit`), the derived-content page says what survives a derivation parameter that changes, and the forms-radiant README, quick start and skill say that `@schema-engine/actions` in the install command is a peer of `@schema-engine/forms`. ([#741](https://github.com/schema-engine/schema-engine/pull/741))
- The published form state container conformance suite also checks that writing over a whole array drops the facts of the removed rows, and that a fact reported while a check is running keeps it from passing. ([#738](https://github.com/schema-engine/schema-engine/pull/738))
- Fix `resolveParticipation` ignoring the constraints of an element named like a row path, such as `people.0.company`, which it resolved as `people.0.0.company`. ([#726](https://github.com/schema-engine/schema-engine/pull/726))
- An app bundles less of the package: `createFormRuntime` and `@schema-engine/forms/state-container` no longer hold the schemas that describe an authored form (including the container child schema), and an app that imports one default element contract no longer holds the schemas of the others. ([#709](https://github.com/schema-engine/schema-engine/pull/709))
- Fix a field or array in a step hidden at first render staying disabled once the step shows. The state of a skipped step's fields now says whether their constraints disable and require them. ([#726](https://github.com/schema-engine/schema-engine/pull/726))
- Fix: an engine with no derivation registered now refuses a field `defaultValue` written as a reference (`{ $from }`) with `forms/unknown-derivation` at its `$from`, instead of reading it as a literal object default that the field drops without a word. ([#737](https://github.com/schema-engine/schema-engine/pull/737))
- The warning for a multi-step form without `view` and without a registered default wizard recipe, and the authoring catalog text that describes it, now say how to silence it: register the `bare-controls` recipe, which a renderer that owns its navigation binds with its own render, or set an explicit `view.$type`. ([#702](https://github.com/schema-engine/schema-engine/pull/702))
- Fix: an esbuild bundle of the forms engine no longer includes every zod locale it never loads. The engine now reads the few zod members it needs by name instead of through the `core` namespace, which cuts `createFormEngine` from about 128 KB to 70 KB gzipped, and the renderer packages shrink with it. ([#695](https://github.com/schema-engine/schema-engine/pull/695))
- Check a value against a Zod schema with `validate` where only a yes or no is needed, so no issues are built. No change in behaviour. ([#754](https://github.com/schema-engine/schema-engine/pull/754))
- The docs and the skill now say what the JSON Schema of a form's submitted values guarantees (keys, types, value declarations, always-required keys) and what it leaves out (field rules and constraint-dependent required keys), with an example that validates on a server with `validateFormValues`. No behaviour changes. ([#749](https://github.com/schema-engine/schema-engine/pull/749))
- Updated dependencies [[`46bd30b`](https://github.com/schema-engine/schema-engine/commit/46bd30b3f2bd31d1f22fc2dc62d7b1fac188291f), [`69f80ff`](https://github.com/schema-engine/schema-engine/commit/69f80ffceb1864674ffaf65364c25671be66ff38), [`a4fa07f`](https://github.com/schema-engine/schema-engine/commit/a4fa07fbe64155a33d526d0e6038c16e2c9ad29e), [`b6cd20d`](https://github.com/schema-engine/schema-engine/commit/b6cd20d6359d84d0d03a8b92a7d2247fa93da201), [`86f4bcd`](https://github.com/schema-engine/schema-engine/commit/86f4bcd68f50b5ca31fa2adbfd5c44ab1991aea8), [`76160ac`](https://github.com/schema-engine/schema-engine/commit/76160ac80e7282bd373e21225f9e44cb420d9211), [`01d7d14`](https://github.com/schema-engine/schema-engine/commit/01d7d14095adfb97d91d3d63af7b92222fdcfbce)]:
    - @schema-engine/actions@0.10.0
    - @schema-engine/registry@0.10.0
    - @schema-engine/layout@0.10.0

## 0.9.1

### Patch Changes

- Adds `formDataValues(engine, config, formData)`, the inverse of `formDataEntries`. A server that receives a native form post uses it to decode the text entries into the values the form declares, with an issue at each field whose text cannot be its value. ([#678](https://github.com/schema-engine/schema-engine/pull/678))
- A form rendered again after the server refused its post can now show the server's errors. Pass them by field path as `serverErrors` beside `snapshot`. A Radiant server render prints each one in its field and marks the control invalid, so a visitor with JavaScript off reads it, and the container then holds them as server errors that clear when the field is edited. `createFormStateContainer` and `createFormRuntime` take the same option. ([#681](https://github.com/schema-engine/schema-engine/pull/681))
- Updated dependencies []:
    - @schema-engine/actions@0.9.1
    - @schema-engine/layout@0.9.1
    - @schema-engine/registry@0.9.1

## 0.9.0

### Minor Changes

- `validateForm` refuses an action `id` that repeats within the list a trigger dispatches, the form's `actions` plus one step's (every step's on a single-step recipe), as a `registry/duplicate-identity` issue at the later entry's `id` that names the first; the same `id` on two wizard steps stays allowed. Step ids are checked by the same helper and keep `forms/duplicate-step-id`, but the message now names the first step. Before, a form with `{ id: 'save' }` in its `actions` and in a step's `actions` validated and `onActionResults` reported two results with `actionId: 'save'`; now rename one, for example `{ id: 'save-draft' }`. ([#650](https://github.com/schema-engine/schema-engine/pull/650))

### Patch Changes

- Adds `constraintHolds(condition, values, fieldPath?)` and the `ConstraintCondition` type, so a host can evaluate one condition with the operators of a form's own constraints instead of keeping a copy of the evaluator. ([#648](https://github.com/schema-engine/schema-engine/pull/648))
- `createFormEngine` and `engine.extend` take `duplicates: 'override' | 'error'` for the element, recipe and action lists. `'error'` throws `duplicate-type` for a repeated `$type`; the default stays `'override'`, and the option applies to its call only. ([#648](https://github.com/schema-engine/schema-engine/pull/648))
- Updated dependencies [[`31e4d13`](https://github.com/schema-engine/schema-engine/commit/31e4d13ad9495ef4e1a878be4d8429ca7a20ff99), [`0fd4073`](https://github.com/schema-engine/schema-engine/commit/0fd40739d98dab477e98e27deda09e7eba906c87), [`33e8721`](https://github.com/schema-engine/schema-engine/commit/33e8721abf43bbbd0080509236801a7732355b5b), [`7f6b72e`](https://github.com/schema-engine/schema-engine/commit/7f6b72e978ef344049086f203b80c982c764cc5f)]:
    - @schema-engine/actions@0.9.0
    - @schema-engine/registry@0.9.0
    - @schema-engine/layout@0.9.0

## 0.8.1

### Patch Changes

- The packages no longer ship `CHANGELOG.md`; each README links the changelog on GitHub. ([#636](https://github.com/schema-engine/schema-engine/pull/636))
- Updated dependencies [[`2b291b4`](https://github.com/schema-engine/schema-engine/commit/2b291b40aaa2874b84dabcf643bb16b28fde13c2)]:
    - @schema-engine/registry@0.8.1
    - @schema-engine/actions@0.8.1
    - @schema-engine/layout@0.8.1

## 0.8.0

### Breaking changes

- Stricter config: unknown keys, duplicate ids, out-of-range counts, empty or repeated option values and non-Unicode regexes are refused; `readonly` is `readOnly` ([#594](https://github.com/schema-engine/schema-engine/pull/594), [#584](https://github.com/schema-engine/schema-engine/pull/584), [#549](https://github.com/schema-engine/schema-engine/pull/549), [#592](https://github.com/schema-engine/schema-engine/pull/592), [#632](https://github.com/schema-engine/schema-engine/pull/632)).
- Each constraint operator has one meaning; lists use `in`, `contains_any` and `contains_all` ([#558](https://github.com/schema-engine/schema-engine/pull/558)).
- Every submit, on the server too, checks each field's value schema; `phone-input` checks E.164 by default ([#618](https://github.com/schema-engine/schema-engine/pull/618), [#614](https://github.com/schema-engine/schema-engine/pull/614)).
- A new config keeps what the user typed ([#607](https://github.com/schema-engine/schema-engine/pull/607)).
- Action `triggers` take items, and `reset`, `auto_save`, `submit` and `GDPRConsent` changed options ([#503](https://github.com/schema-engine/schema-engine/pull/503), [#525](https://github.com/schema-engine/schema-engine/pull/525), [#546](https://github.com/schema-engine/schema-engine/pull/546), [#552](https://github.com/schema-engine/schema-engine/pull/552), [#557](https://github.com/schema-engine/schema-engine/pull/557)).
- A custom `FormStateContainer` or renderer needs the new members ([#505](https://github.com/schema-engine/schema-engine/pull/505), [#578](https://github.com/schema-engine/schema-engine/pull/578), [#579](https://github.com/schema-engine/schema-engine/pull/579), [#596](https://github.com/schema-engine/schema-engine/pull/596)).

### Changes

- New `minDate` and `maxDate` rules, new triggers, option descriptions, `showTitle`, `readOnly` on every element, and fixes to validation, start values and the submission schema. All changes: [#609](https://github.com/schema-engine/schema-engine/pull/609).

## 0.7.0

### Minor Changes

- [#477](https://github.com/schema-engine/schema-engine/pull/477) [`d93d30e`](https://github.com/schema-engine/schema-engine/commit/d93d30e8a816249d526f875875277cfbccd7e333) Thanks [@andeeplus](https://github.com/andeeplus)! - The Schema Engine packages that an app shares between packages are now peer dependencies, so an install holds one copy of each. A second copy of `@schema-engine/registry` would have its own `RegistryError`, so `instanceof RegistryError` failed for an error thrown from the other copy; the layout theme brand already guarded against duplicates for the same reason.

    - `@schema-engine/registry` is a peer dependency of `@schema-engine/layout`, `@schema-engine/actions`, `@schema-engine/forms` and `@schema-engine/forms-radiant`.
    - `@schema-engine/layout` and `@schema-engine/actions` are peer dependencies of `@schema-engine/forms`.
    - None of them is a regular dependency any more. Install the packages you use next to the ones they share:

    ```sh
    # Before: pnpm add @schema-engine/forms zod
    pnpm add @schema-engine/forms @schema-engine/layout @schema-engine/actions @schema-engine/registry zod

    # Before: pnpm add @schema-engine/layout zod
    pnpm add @schema-engine/layout @schema-engine/registry zod

    # Before: pnpm add @schema-engine/actions zod
    pnpm add @schema-engine/actions @schema-engine/registry zod
    ```

    A renderer takes the same set as `@schema-engine/forms` plus itself: `pnpm add @schema-engine/forms-react @schema-engine/forms @schema-engine/layout @schema-engine/actions @schema-engine/registry react react-dom zod`, and for Radiant `@schema-engine/forms-radiant` with its `@ecopages` packages. `RegistryError` carries no brand: a package manager reports a missing or mismatched peer, which is the install to fix.

### Patch Changes

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`31de0b0`](https://github.com/schema-engine/schema-engine/commit/31de0b0427f591a48a0ed417c68cf2b69b10fe89) Thanks [@andeeplus](https://github.com/andeeplus)! - `validateForm` points an area claim issue at the key that set the claim: a field whose `grid.responsive.default.area` overrides its `grid.area` with an area the template does not draw is reported at `['grid', 'responsive', 'default', 'area']`, no longer at `['grid', 'area']`.

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`8c96d69`](https://github.com/schema-engine/schema-engine/commit/8c96d691f973d89484f4f9e7ea08e207df367fa7) Thanks [@andeeplus](https://github.com/andeeplus)! - The swap case of the form state container conformance suite in `@schema-engine/forms/testing` checks the snapshot its one update notified with after the swap, and unsubscribes. It used to assert inside the listener and leave it subscribed, so a store that failed the case also failed the validation it ran afterwards, and logged an `AssertionError` that failed no test.

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`180d992`](https://github.com/schema-engine/schema-engine/commit/180d992e19f56c0afa6cc7addf2fd27982ce84fb) Thanks [@andeeplus](https://github.com/andeeplus)! - `validateForm` reports a form or step grid that sets `columns: 'tracks'` under a layout theme that declares no `grid.tracks`, at the `columns` key that sets it, where that value is in effect (a top-level `'tracks'` that `responsive.default` overrides is not reported) (`Form grid sets columns 'tracks' but the theme declares no grid.tracks ...`). A document is data, so the mistake is reported by validation and does not crash rendering. Layout exports `gridTracksIssues(grid, theme.grid)` for other domains, returning `LayoutIssue`s like `gridSpanIssues`.
- Updated dependencies [[`05edcc4`](https://github.com/schema-engine/schema-engine/commit/05edcc4b244995b3898c7f938051b71813baabbe), [`fbcfc8b`](https://github.com/schema-engine/schema-engine/commit/fbcfc8b6483fca44bb55ffa54d6b37e2291ce2f4), [`8e481da`](https://github.com/schema-engine/schema-engine/commit/8e481daa3899d8641d20a24db52a1cb73f4b7cc7), [`fbcba64`](https://github.com/schema-engine/schema-engine/commit/fbcba647d7b1dae923887b2da7eceb8faf1cd1b3), [`e68652a`](https://github.com/schema-engine/schema-engine/commit/e68652aa22c56721d0c348fada478c0b84ca782d), [`a69b1b6`](https://github.com/schema-engine/schema-engine/commit/a69b1b6990eb89d3e46905a62f2b4672815d9ea9), [`534951b`](https://github.com/schema-engine/schema-engine/commit/534951b512d2f1a14f324e6f7949698cdc1e7752), [`180d992`](https://github.com/schema-engine/schema-engine/commit/180d992e19f56c0afa6cc7addf2fd27982ce84fb), [`fd5d32d`](https://github.com/schema-engine/schema-engine/commit/fd5d32d7b539b815644148027f7c18e1e75e0012), [`15c9959`](https://github.com/schema-engine/schema-engine/commit/15c9959004cabae87d258d51373b27ccc3ef949b), [`b150e0a`](https://github.com/schema-engine/schema-engine/commit/b150e0ae706144a37ebac89d793c18b55d4457fa), [`17b345b`](https://github.com/schema-engine/schema-engine/commit/17b345b559964b684f6404b5fb462abd38e7be0e), [`cd58d28`](https://github.com/schema-engine/schema-engine/commit/cd58d28fbe9bc768243a1ebef9f1a1a56318304e), [`d93d30e`](https://github.com/schema-engine/schema-engine/commit/d93d30e8a816249d526f875875277cfbccd7e333)]:
    - @schema-engine/layout@0.7.0
    - @schema-engine/registry@0.7.0
    - @schema-engine/actions@0.7.0

## 0.6.0

### Minor Changes

- [#449](https://github.com/schema-engine/schema-engine/pull/449) [`1f80c6b`](https://github.com/schema-engine/schema-engine/commit/1f80c6b001fcdbf0b6b038e799bea6aceba62844) Thanks [@andeeplus](https://github.com/andeeplus)! - Containers declare their children with `childPaths`, and forms checks an element tree with the registry's `safeParseTree`. In 0.5 an input was a container because its schema declared `elements`. Now an element that holds `elements` adds `childPaths: [{ keys: ['elements'], list: true }]` to its registration, and `accepts: ['tab']` limits which elements it takes: an element outside the list is a `registry/not-accepted` issue at its `$type`. The schema still declares `elements`.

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

- [#446](https://github.com/schema-engine/schema-engine/pull/446) [`7d5319a`](https://github.com/schema-engine/schema-engine/commit/7d5319a367314501965b5813ec37b12ecb9cad11) Thanks [@andeeplus](https://github.com/andeeplus)! - `FormEngine` exposes its registries as readonly properties, and the 13 methods that read them are removed. `engine.elements`, `engine.recipes`, `engine.actions` and `engine.validations` are the read-only registries the engine already held (`ElementRegistry`, `RecipeRegistry`, `ActionRegistry` and `ValidationRegistry`), so each has `get`, `has`, `all`, `keys`, `size` and `kind`. `ActionRegistrationRegistry` is renamed `ActionRegistry`, beside the other two, and is the type of `engine.actions`.

    | Before                                                   | After                                                    |
    | -------------------------------------------------------- | -------------------------------------------------------- |
    | `getElement(id)`, `getRecipe(id)`, `getAction(id)`       | `elements.get(id)`, `recipes.get(id)`, `actions.get(id)` |
    | `hasElement(id)`, `hasRecipe(id)`, `hasAction(id)`       | `elements.has(id)`, `recipes.has(id)`, `actions.has(id)` |
    | `getAllElements()`, `getAllRecipes()`, `getAllActions()` | `elements.all()`, `recipes.all()`, `actions.all()`       |
    | `getElementIds()`, `getRecipeIds()`, `getActionTypes()`  | `elements.keys()`, `recipes.keys()`, `actions.keys()`    |
    | `getValidationRegistry()`                                | `validations`                                            |

    `getAll*()` and `get*Ids()` returned mutable copies. `all()` and `keys()` return frozen arrays, so copy one (`[...engine.elements.all()]`) before sorting or changing it.

    `engine.actions` is a lookup the actions package takes as it is: `ActionDispatcher` and `parseActions` no longer take the engine itself, but `engine.actions`. The three registries carry the hint of an unregistered `$type` (`Register it with createFormEngine({ actions: [...] }).`), so `parseActions(engine.actions, input)` reports it.

    `getViewRecipe(engine, config)` from `@schema-engine/forms/recipes` takes `{ readonly recipes: RecipeRegistry }` instead of `{ getRecipe(id) }`: a `FormEngine` still works, and a hand-written `{ getRecipe }` adapter breaks.

    ```ts
    // before
    const types = engine.getAllElements().map(({ $type }) => $type);
    const registry = engine.getValidationRegistry();
    const dispatcher = new ActionDispatcher(engine);
    // after
    const types = engine.elements.all().map(({ $type }) => $type);
    const registry = engine.validations;
    const dispatcher = new ActionDispatcher(engine.actions);
    ```

    A test that replaced a method with `vi.spyOn(engine, 'getAction')` registers the action it needs with `createFormEngine({ actions: [...] })` instead: the registries are frozen.

    **`FormEngine` is a type, and the schema internals are gone.** `createFormEngine` is the one way to make an engine: the `FormEngine` class and its constructor are no longer exported, so import `FormEngine` as a type. `engine.getSchemaArtifacts()`, `engine.getSchemaRegistry()` and `engine.getFormConfigSchema()` are removed, since they returned Zod objects. Validate a form config with `engine.validateForm` or `engine.safeValidateForm`, export JSON Schema with `generateFormConfigSchema`, `generateJSONSchemaCollection` or `generateActionConfigSchema`, hand `getFormConfigStandardSchema()` to a tool that takes Standard JSON Schema, and read titles and descriptions with `getSchemaCatalog()`.

    ```ts
    // before
    import { FormEngine } from '@schema-engine/forms';
    const engine = new FormEngine(registries);
    engine.getFormConfigSchema().safeParse(config).success;
    // after
    import { createFormEngine, type FormEngine } from '@schema-engine/forms';
    const engine: FormEngine = createFormEngine({ elements, recipes, actions });
    engine.safeValidateForm(config).success;
    ```

- [#447](https://github.com/schema-engine/schema-engine/pull/447) [`b75f9bb`](https://github.com/schema-engine/schema-engine/commit/b75f9bb5b6e158a846773c394660450e00fa26ca) Thanks [@andeeplus](https://github.com/andeeplus)! - **JSON Schema targets use the Standard JSON Schema names, and an unsupported target throws.** Write `'draft-07'` and `'draft-04'` instead of `'draft-7'` and `'draft-4'` in `generateFormConfigSchema`, `generateJSONSchemaCollection` and `generateActionConfigSchema`. Their `target` is now `JSONSchemaTarget` from `@schema-engine/registry`: `'draft-2020-12'` (the default), `'draft-07'`, `'draft-04'` or `'openapi-3.0'`. Any other target, a misspelling included, throws before a schema is converted. The Standard converters of `getFormConfigStandardSchema()` and `getActionConfigStandardSchema()` throw the same way, where they used to hand the string to Zod. `submissionSchema` writes `'draft-2020-12'`, `'draft-07'` and `'openapi-3.0'` only and now checks the target before any field: a `'draft-04'` submission export throws, where 0.5 passed it to a non-Zod field's own converter.

    ```ts
    // before
    engine.generateFormConfigSchema({ target: 'draft-7' });
    engine.generateJSONSchemaCollection({ target: 'draft-4' });
    // after
    engine.generateFormConfigSchema({ target: 'draft-07' });
    engine.generateJSONSchemaCollection({ target: 'draft-04' });
    ```

    A `'draft-04'` export addresses its collection entries and its form config document by `id`, the identifier a draft-04 validator reads, where it wrote `$id`.

    **The export types the children of every container.** The `elements` of every container are typed by what the container accepts, whichever library wrote its schema. In 0.5 only a Zod schema whose `elements` was a plain array, a pipe or a prefault was typed, so a Valibot or hand-written container, a Standard JSON Schema one, and a Zod container whose `elements` was `optional`, `default`, `nullable` or `readonly` listed children that accepted any object, and `accepts` was not in the export.

    - Each child is `{ anyOf: [{ $ref }, ...] }` over the `accepts` of the container's `childPaths` (every element of the engine without `accepts`), in `generateFormConfigSchema()`, `generateJSONSchemaCollection()` and the Standard JSON Schema getters. The items of the list change, and its `required`, `minItems` and `maxItems` stay.
    - Each child refers to the definition of an element (`#/$defs/element:tab`, or its URI in a collection), not to the shared `__schema0` definition that held the element union in 0.5.
    - An element, an action or a recipe whose schema the export cannot read (a Valibot schema, a hand-written one) is a definition of the form config and an entry of `generateJSONSchemaCollection()`, as one that exports itself is. A container of that kind is an object that holds its `$type`, its appearance axes and an optional `elements` list, typed the same way. `generateActionConfigSchema(type)` and `getActionConfigStandardSchema(type)` answer for such an action with an object that holds its `$type` and the `id`, `enabled` and `triggers` every action carries, where they returned `undefined`.
    - Two mistakes throw a `RegistryError` when you export, not when the engine is built: `'unknown-accepted-type'` when `accepts` names a `$type` that no element registers, and `'unreachable-child-path'` when the container's `elements` is nullable or behind `allOf`, a union or a reference, or when the container's Standard JSON Schema is a resource of its own: a non-fragment `$id` (`id` for draft-04). Remove that identifier; a fragment such as `$id: '#panel'` is fine.
    - An open slot is a list: a container written as a Standard JSON Schema with an open `elements` (`{}`) exports `{ type: 'array', items: ... }`, since forms reads `elements` only as a list (a container declares `list: true`).

- [#460](https://github.com/schema-engine/schema-engine/pull/460) [`42aa01a`](https://github.com/schema-engine/schema-engine/commit/42aa01a3e0703b75144f871cbe3e0c113612ee6d) Thanks [@andeeplus](https://github.com/andeeplus)! - The `masked-input` contract is for fixed-width codes such as card numbers, card expiry and postcodes. Its `mask` is slots `0`, `a`, `*` and your `definitions`, `\` escapes and plain separators, which are never part of the unmasked value. The value is always text.

    - `{...}` fixed text and `[...]` optional sections are no longer accepted: an unescaped `{`, `}`, `[` or `]` is rejected with an issue on `mask`. A backtick is now a plain separator. To migrate, use plain separators; move a leading code such as `+7` into the label or a separate field; use `phone-input` for phone numbers, and `input` plus validation for an IBAN or any value whose length varies.
    - A mask with a line feed or carriage return, escaped or not, produces an issue on `mask`: a single-line input cannot hold it, so a renderer would have shown less than the pattern says.
    - A mask without slots produces an issue on `mask`. Each definition key must be one Basic Multilingual Plane character. Use a different key, such as `X`, for a slot whose key was a supplementary Unicode character. Supplementary characters can still be plain separators.
    - `unmask: 'typed'` is removed: on a pattern mask it gave the unmasked text, so use `unmask: true`. With `unmask: true` the value holds the slot characters and no separators.
    - `lazy`, `overwrite` and `placeholderChar` are removed and ignored if a document still sets them. `lazy: false` showed the template while typing, and with `unmask: false` it could put placeholder characters such as `_` in the submitted value; that no longer happens. `overwrite: true` replaced characters instead of inserting them; typing now always inserts.
    - The example config and the element description are a card number, not an IBAN.

    If you installed the shadcn masked input, update its source with `shadcn add` again: the installed wrapper still reads the removed keys, and the new one no longer needs the `imask` package.

    Editing preserves generated separators, and a selection, deleted or cut, removes only the slot characters it covers. Unmasked defaults fill slots directly. Changing the pattern or its definitions in the copied React input reports the new value when it changes.

- [#448](https://github.com/schema-engine/schema-engine/pull/448) [`d19f372`](https://github.com/schema-engine/schema-engine/commit/d19f372888cbde7ea812583a2d51c9d78762ec85) Thanks [@andeeplus](https://github.com/andeeplus)! - Each export has one import path, and the root entry exports less. `@schema-engine/forms` and `@schema-engine/forms/recipes` no longer re-export what another package declares. Import `formatIssuePath` from `@schema-engine/registry`, and the three recipe types from `@schema-engine/layout`.

    | Before                                                                   | After                                                             |
    | ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
    | `import { formatIssuePath } from '@schema-engine/forms'`                 | `import { formatIssuePath } from '@schema-engine/registry'`       |
    | `import type { RecipeMetadata } from '@schema-engine/forms/recipes'`     | `import type { RecipeMetadata } from '@schema-engine/layout'`     |
    | `import type { RecipeSlotDefaults } from '@schema-engine/forms/recipes'` | `import type { RecipeSlotDefaults } from '@schema-engine/layout'` |
    | `import type { RecipeViewSchema } from '@schema-engine/forms/recipes'`   | `import type { RecipeViewSchema } from '@schema-engine/layout'`   |

    `defineRecipeSpec` stays on `@schema-engine/forms/recipes` and `DEFAULT_WIZARD_RECIPE` on `@schema-engine/forms`: they are what `@schema-engine/forms-radiant` re-exported, and it no longer does. `@schema-engine/layout` and `@schema-engine/registry` are dependencies of `@schema-engine/forms`, so a project that imports them directly lists them in its own `package.json`.

    Removed from the root entry:

    | Removed                                                   | Instead                                                                                                                                         |
    | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
    | `ValidateFormOptions`                                     | Nothing: it typed the options of `validateFormConfig`, which is not exported. Validate with `engine.validateForm` or `engine.safeValidateForm`. |
    | `markNormalizedFormConfig`, `markNormalizedElementConfig` | `engine.defineForm`, `engine.validateForm` and `engine.validateElement`. Only an engine brands a config, after it validated it.                 |
    | `validateRegistrationConfig(schema, config)`              | `safeParseStandardSchema(schema, config)` of `@schema-engine/registry`, which returns `{ success, data }` or `{ success, error }`.              |
    | `ValidationElementTree`                                   | `readonly ValidationElement[]`, which the root now exports as a type.                                                                           |

    `ValidationRuleError`, which `ValidationRegistry.createSchema` throws for an unregistered rule `$type` or a handler that throws, is exported, so `instanceof` works.

- [#447](https://github.com/schema-engine/schema-engine/pull/447) [`5714552`](https://github.com/schema-engine/schema-engine/commit/5714552399a90f1f31ec74df5cbb30c2e83a0892) Thanks [@andeeplus](https://github.com/andeeplus)! - **Zod `^4.5.0` is required.** The peer range of `zod` was `^4.0.17`, which promised more than the packages work with: Zod before 4.2.0 has no Standard JSON Schema target names and no `~standard.jsonSchema`, and the JSON Schema export of the forms engine needs Zod 4.5.0, where the catalog ids of a schema are written as `$defs` entries. Update `zod` to 4.5.0 or later.

    ```json
    // before
    { "peerDependencies": { "zod": "^4.0.17" } }
    // after
    { "peerDependencies": { "zod": "^4.5.0" } }
    ```

### Patch Changes

- [#459](https://github.com/schema-engine/schema-engine/pull/459) [`736ca5c`](https://github.com/schema-engine/schema-engine/commit/736ca5c807abc57d1dc362fa0997dbd306bb49f2) Thanks [@andeeplus](https://github.com/andeeplus)! - Diagnostics are plain tagged `console` messages, and `@ecopages/logger` is no longer a dependency. They no longer include submitted values, saved drafts, analytics event data, an action's returned data or a thrown value that is not an `Error`. The debug messages, which nothing could turn on, are removed.

- [#455](https://github.com/schema-engine/schema-engine/pull/455) [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077) Thanks [@andeeplus](https://github.com/andeeplus)! - The published packages resolve under `node16` and `nodenext` module resolution, and declare what they are.

    - The declaration files write their relative imports with an extension (`./types.js`), so a consumer on `node16` or `nodenext` finds the exports of `@schema-engine/actions`, `forms`, `forms-react`, `layout` and `forms-radiant`, where the entry resolved to no exports. `@schema-engine/forms-radiant` no longer writes `export * from './recipes/index.d.ts'`, which was an error (TS2846) for a project with `skipLibCheck: false`.
    - Upgrade every Schema Engine package you use to 0.6 together: the six share one version, and a 0.6 package does not work with a 0.5 one.
    - `@schema-engine/actions` has an `exports` map (`.` and `./package.json`) with only the `import` condition, as the other packages had in 0.5, so `require('@schema-engine/actions')` throws `ERR_PACKAGE_PATH_NOT_EXPORTED`. The packages are ESM: from CommonJS, load them with `import()`. `@schema-engine/registry` exports `./package.json`.
    - No package declares an `engines` field. 0.5 declared `node: ^24.22.0 || >=26.0.0`.
    - `@schema-engine/forms-radiant` no longer lists `@schema-engine/actions` as a dependency, which nothing imported.

- Updated dependencies [[`80e9cab`](https://github.com/schema-engine/schema-engine/commit/80e9cab742178fddd421b754a4f368b5ce4b7f26), [`736ca5c`](https://github.com/schema-engine/schema-engine/commit/736ca5c807abc57d1dc362fa0997dbd306bb49f2), [`bacef31`](https://github.com/schema-engine/schema-engine/commit/bacef3173f05807b5fed658655d401558450d04c), [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077), [`5addcce`](https://github.com/schema-engine/schema-engine/commit/5addcceecabfc0d94580435217ce13fc566a3410), [`612d332`](https://github.com/schema-engine/schema-engine/commit/612d33213af7d9a1d2a71ebf7ccddf8279c492c7), [`80e9cab`](https://github.com/schema-engine/schema-engine/commit/80e9cab742178fddd421b754a4f368b5ce4b7f26), [`7e86306`](https://github.com/schema-engine/schema-engine/commit/7e86306754c0e1689205c33cafba9fdc07d37aff), [`56381d9`](https://github.com/schema-engine/schema-engine/commit/56381d9d82a9b50a6ac5d9723354a82984de8609), [`5714552`](https://github.com/schema-engine/schema-engine/commit/5714552399a90f1f31ec74df5cbb30c2e83a0892)]:
    - @schema-engine/actions@0.6.0
    - @schema-engine/layout@0.6.0
    - @schema-engine/registry@0.6.0

## 0.5.3

### Patch Changes

- [#424](https://github.com/schema-engine/schema-engine/pull/424) [`5220973`](https://github.com/schema-engine/schema-engine/commit/5220973b4ef4a1c766deae90754448d0354f7c3c) Thanks [@andeeplus](https://github.com/andeeplus)! - Each step in the runtime snapshot, and so in `FormWizard`, carries its `title` from the step config, so a stepper reads `step.title` instead of looking it up by id in its own copy of the config. A step of a validated form config always has one; `title` is optional in the type only because `FormRuntimeStep`, which a hand-built runtime config uses, does not require it.

- [#422](https://github.com/schema-engine/schema-engine/pull/422) [`bd9ad38`](https://github.com/schema-engine/schema-engine/commit/bd9ad38ce401866f163b102c131ecd2ff9e19538) Thanks [@andeeplus](https://github.com/andeeplus)! - Adds the `FormWizard` type: the current step, every step's state, `navigating` and the commands `next`, `back` and `goTo`, which each renderer hands to its app (`useFormWizard()` in React, `FormController.wizard` in Radiant).

- [#415](https://github.com/schema-engine/schema-engine/pull/415) [`8c6eb8b`](https://github.com/schema-engine/schema-engine/commit/8c6eb8b24e431faed08eaa31d815e364557a310b) Thanks [@andeeplus](https://github.com/andeeplus)! - `formatIssuePath` now lives in `@schema-engine/registry`; import it from there. `@schema-engine/forms` still re-exports it, so existing imports keep working. Its output for the paths it already took is unchanged, and it now also takes a missing path and the `{ key }` segments of a Standard Schema issue.

    An action of a form or of a step whose `$type` no registration answers is now reported as `No registration for $type '<type>'. Register it with createFormEngine({ actions: [...] }).` (it was `Unknown action type '<type>'. Register it in the action registry.`), at the same path, because `parseActions` now checks each entry with `safeParseNode`.

- [#427](https://github.com/schema-engine/schema-engine/pull/427) [`73787a2`](https://github.com/schema-engine/schema-engine/commit/73787a276e113037ad03122a90ef880ef936d0e4) Thanks [@andeeplus](https://github.com/andeeplus)! - Add the `@schema-engine/forms/default-elements` entry, which holds the contract of each of the 18 default elements: `input`, `textarea`, `number`, `select`, `checkbox`, `checkbox-group`, `switch`, `radio`, `slider`, `combobox`, `drop-zone`, `fieldSet`, `input-otp`, `phone-input`, `masked-input`, `arrayElements`, `submit` and `submission-alert`. A contract (`CheckboxElementContract`) is an element registration without `render` and `validations`: its `$type`, schema, metadata, value declaration, container kind and appearance axes, so every renderer of an element agrees on them. The entry also exports each element's schema, types and `xFieldValue` declaration (`CheckboxFieldConfigSchema`, `CheckboxFieldConfig`, `checkboxFieldValue`, and so on, the same names the renderers exported until now), `defaultElementContracts` (a registry of all of them, built with `createRegistry` and `duplicates: 'error'`), and the types `ElementBindings`, `ElementBinding`, `InputContract` and `StaticContract`. A renderer binds `render` to a contract with `defineInput({ ...CheckboxElementContract, render })`, or binds every contract at once with `bindRegistry(defaultElementContracts, bindings)` from `@schema-engine/registry`, with `bindings satisfies ElementBindings<typeof defaultElementContracts>` checking each `render` against its own schema.

    Where the two renderers had drifted, the contract is the one both now share: the `masked-input` value accepts text, a number or a date with `unmask: 'typed'` (it was text only in Radiant), the `input-otp` completeness rule is `^.{length}$` (the pattern rule skips an empty value, so an empty optional code stays valid), the `arrayElements` `initialValues` record holds `unknown` (the shadcn copy held `any`), the slider value falls back to the bounds 0 and 100, and each element has one `metadata` name and description (`OTP Input`, `Masked Input`, `Phone Input`, and the longer descriptions of the shadcn copies).

- [#432](https://github.com/schema-engine/schema-engine/pull/432) [`81147d5`](https://github.com/schema-engine/schema-engine/commit/81147d5b685f74ea6aecff1ec9cc803808ec284f) Thanks [@andeeplus](https://github.com/andeeplus)! - Validation checks `grid.span`. A field that sets `span` and `width`, `offset`, `column` or `area` in one breakpoint is rejected at the conflicting key, a `span` under a grid whose `columns` are `'auto'` at any breakpoint is rejected at the `span` key (CSS cannot count the tracks of `auto`, so the span would be one track), and so is a `span` on a subgrid. A span inside a subgrid is checked against the grid the subgrid sits on. `autoFlow` is accepted on a form's or a step's grid and rejected inside `responsive`.

- [#433](https://github.com/schema-engine/schema-engine/pull/433) [`5311534`](https://github.com/schema-engine/schema-engine/commit/5311534a1d22902fa95174e455bbcafa0f38eda2) Thanks [@andeeplus](https://github.com/andeeplus)! - The JSON Schema export reads the schema of every registration kind (an element, an action, a validation rule and a recipe slot) by one rule. A Zod schema, classic or Mini, goes through the Zod converter as before. Any other schema that provides Standard JSON Schema (`~standard.jsonSchema`), such as ArkType or a schema you write, is now exported as what its `input()` or `output()` returns for the `io` and `target` you ask for, where it used to be listed by its shape. A schema that provides neither is still listed by its shape; Valibot and Effect Schema do not provide `~standard.jsonSchema`, so they still are.

    How such a schema is embedded: its `$schema` is dropped; a schema whose `$ref`s point into itself (ArkType's recursive types) is moved to the document's definitions as `embedded-1` and so on, or to a collection entry of its own, so its references still resolve (only the schema's own resource is rewritten, so a nested subschema with its own `$id` keeps its references); the anchors (`$anchor`, `$dynamicAnchor`, a draft-07 `$id: '#name'`) of each embedded schema carry its place (`embedded-1-node`), so two schemas that declare the same one do not clash; a document keeps the catalog metadata (`title`, `description`, `componentType`, `category`) beside the schema's keywords where it does not set them; and a converter that throws for the target (ArkType for `openapi-3.0`) lists the schema by its shape and logs a warning instead of failing the export.

    `submissionSchema(config)` reads its value schemas by the same rule. A classic Zod value schema now goes through the Zod converter like a Zod Mini one, so a type JSON Schema cannot represent (a date) is written as `{}` instead of throwing. A value schema's `$schema` is dropped and a recursive one is moved to the submission schema's definitions.

- [#426](https://github.com/schema-engine/schema-engine/pull/426) [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375) Thanks [@andeeplus](https://github.com/andeeplus)! - Validation checks `grid.subgrid`. A subgrid must be a container that holds elements and sets no `width`, `offset`, `column`, `area`, `justifySelf` or `placeSelf`; it is rejected under a grid that draws `areas`, on an array (subgrid rows are not supported yet), and inside `responsive`. A `width` or `offset` inside a subgrid now counts against the grid it sits in, so it conflicts with that grid's `columns`, `minColumnWidth` or `areas`, at the inner element's own key. The new `gridTrackItems(elements)` returns the elements that count a grid's tracks, the children of every subgrid included; the renderers pass it to `getGridVariables`.

- [#419](https://github.com/schema-engine/schema-engine/pull/419) [`ea85297`](https://github.com/schema-engine/schema-engine/commit/ea85297cf18cb1c4d267d57d0637c29a0eedde30) Thanks [@andeeplus](https://github.com/andeeplus)! - The checks of an element, a view recipe and a validation rule use `safeParseNode` from `@schema-engine/registry`, like the actions of a form, so each says the same thing about a `$type` it cannot use, and keeps its hint on where to register it:

    - An element `$type` nothing registers is `No registration for $type 'phone'. Register it with createFormEngine({ elements: [...] }).` (it was `Unknown element type 'phone'. Register it with createFormEngine({ elements: [...] }).`), at the same path.
    - A `view.$type` nothing registers is `No registration for $type 'nope'. Register it with createFormEngine({ recipes: [...] }).` (it was `Unknown view recipe 'nope'. Register it with createFormEngine({ recipes: [...] }).`), at the same path. An empty `view.$type` is now reported as an unregistered type; it was `Must be a non-empty string.`.
    - A rule `$type` nothing registers is `No registration for $type 'postalcode'. Register it with createFormEngine({ validations: [...] }). Registered rules: required, ...` (it was `Unknown validation rule 'postalcode'. Register it with createFormEngine({ validations: [...] }). Registered rules: required, ...`), at the same path, and the error `createSchema` throws for it says the same.
    - `validateElement` and `validateElementConfig` given a value that is not an object report `Expected an object with a string $type.` at `[]` (it was `Invalid element configuration: missing $type.` at `['$type']`), and an object without a string `$type` reports `Expected a string $type.` at `['$type']` (it was `Invalid element configuration: missing $type.`, at the same path). The same applies to a child of an element when its container's schema does not check the children: a container that uses `elementChildrenSchema` still reports a child that is not an object or has no `$type` itself, so those issues are unchanged, and a custom container that does not use it now reports the child with these messages at the child's path.

    The other issues, their paths and the normalized result are unchanged.

- [#429](https://github.com/schema-engine/schema-engine/pull/429) [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75) Thanks [@andeeplus](https://github.com/andeeplus)! - The slot schemas of a recipe spec can be any Standard Schema that validates synchronously: Zod Mini, Valibot or one you write with `standardSchema`. `defineProtocolRecipeSpec` and `defineRecipeSpec` build the view schema themselves, so a spec no longer needs `zod/mini`. A recipe registration carries the slot schemas as `slotSchemas`, and `createRecipeRegistry` (so `createFormEngine`) throws when they do not list exactly the recipe's `slots`, or one is not a Standard Schema. `bindRecipe`, `readSlotConfig`, `getSlotConfig`, `defineFormRecipe`, `defineRecipe` (React and Radiant), `useViewConfig` and `RadiantRecipePayload` take any Standard Schema instead of a Zod one. Specs with Zod Mini slot schemas need no change: the same call gives the same types for `view`, `slotDefaults` and `getSlotConfig`, and the same JSON Schema. In the JSON Schema export, a Zod slot is exported in full, a slot that provides Standard JSON Schema (`~standard.jsonSchema`) is exported as what it returns, and any other slot (Valibot, or a hand-written one without `jsonSchema`) is listed as an open object (`additionalProperties: {}`) with the `appearance` values the recipe declares for it. `@schema-engine/forms-react` and `@schema-engine/forms-radiant` now depend on `@standard-schema/spec` for these types.

    Breaking, and shipped as a patch while the packages have no users outside this repository:

    - `spec.schema` and `recipe.schema` are no longer Zod schemas, so `.parse`, `.safeParse`, `.shape` and passing them to `z.toJSONSchema`, `z.extend` or `z.safeExtend` fail. Validate with `safeParseStandardSchema(spec.schema, view)` from `@schema-engine/registry` (or `safeParseNode`), get a JSON Schema from the forms engine (`describeRecipe`, `generateJSONSchemaCollection`), and compose from `spec.slotSchemas`.
    - `RecipeViewSchema<TType, TSlots>` is now a `StandardSchemaV1<Input, Output>`, not a `ZodMiniObject`. Read its types with `StandardSchemaV1.InferInput` and `InferOutput`.
    - `appearanceAxes` on a slot whose schema input has no `appearance` key is a compile error, for every slot schema and not only strict Zod objects. A non-strict `z.object` slot without an `appearance` key used to pass, because it dropped the key instead of rejecting it; it now fails to compile. The runtime check that probed the schema for the key is gone, since Standard Schema reports no issue codes to probe with, and `resolveRecipeView` removes `appearance` before the slot schema parses. A spec cast past the types now fails only at compile time. Migration: add `appearance: z.optional(AppearanceConfigSchema)` (or the library's equivalent) to the slot schema, or use a loose object; a hand-written slot states its input type with `standardSchema<TOutput, TInput>`.
    - Messages changed. A key the recipe does not declare is an issue at that key (`Recipe 'x' does not accept view key 'y'. Allowed: ...`) and not an `unrecognized_keys` issue at the view. A bad `slotDefaults` entry reads `slotDefaults.<slot> is invalid: <path>: <message>`, with the message of the slot library and the offending key in the path (an unknown key a library reports on the object, as Zod does, is named at the key).

- Updated dependencies [[`61750ae`](https://github.com/schema-engine/schema-engine/commit/61750ae1c1739331d93590d4b745cff7847fdbcc), [`81147d5`](https://github.com/schema-engine/schema-engine/commit/81147d5b685f74ea6aecff1ec9cc803808ec284f), [`a2a2fc7`](https://github.com/schema-engine/schema-engine/commit/a2a2fc7360c46c2b25c78ed259173434a5ea8ccf), [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375), [`02f21c9`](https://github.com/schema-engine/schema-engine/commit/02f21c9ddc51e0b1d7712854707580f5b4e895d0), [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75), [`67e2556`](https://github.com/schema-engine/schema-engine/commit/67e25562959cc0242a56a59ec8d982f6e21fc93b), [`bdff897`](https://github.com/schema-engine/schema-engine/commit/bdff897952056ea0a4033e014692f5afc78c96d0), [`40a3d6f`](https://github.com/schema-engine/schema-engine/commit/40a3d6f8f111ebcd00cad0e72d056d5aa3710488), [`a719ba4`](https://github.com/schema-engine/schema-engine/commit/a719ba4e773cd3223bb7e4e6723e82a1006d1874), [`e1813af`](https://github.com/schema-engine/schema-engine/commit/e1813af3efa2c20e93f3a790651dc29a5115d2d0), [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75)]:
    - @schema-engine/layout@0.5.2
    - @schema-engine/actions@0.5.2
    - @schema-engine/registry@0.5.2

## 0.5.2

No changes in this release.

## 0.5.1

### Patch Changes

- [#396](https://github.com/schema-engine/schema-engine/pull/396) [`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39) Thanks [@andeeplus](https://github.com/andeeplus)! - Drop the `typescript` peer dependency. JavaScript projects no longer install TypeScript with Schema Engine, and TypeScript 6 and later no longer warn.

- [#403](https://github.com/schema-engine/schema-engine/pull/403) [`174a427`](https://github.com/schema-engine/schema-engine/commit/174a42755c3295a34d3e7a2c35c2be6616158433) Thanks [@andeeplus](https://github.com/andeeplus)! - The form state container conformance suite no longer depends on Vitest, so `vitest` is no longer a peer dependency. Pass your runner's `describe` and `test`: `formStateContainerConformance(createStore, { describe, test })` works with Vitest, Jest, Bun and `node:test`.
- Updated dependencies [[`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39), [`31caacb`](https://github.com/schema-engine/schema-engine/commit/31caacb15911743031a4fd79ba5453a2003d9927)]:
    - @schema-engine/registry@0.5.1
    - @schema-engine/actions@0.5.1
    - @schema-engine/layout@0.5.1
