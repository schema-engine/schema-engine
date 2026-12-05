# @schema-engine/forms

## 0.8.0

### Minor Changes

- [#516](https://github.com/schema-engine/schema-engine/pull/516) [`0f33b3f`](https://github.com/schema-engine/schema-engine/commit/0f33b3f792b71c06ccbd394edd74522ac35387d1) Thanks [@andeeplus](https://github.com/andeeplus)! - Name the built-in action buttons by their visible text. The submit, next and previous buttons of the `actions` slot set an `aria-label`, so a screen reader heard "Submit form" while the button showed "Submitting...", and an author's `aria-label` that did not contain the visible text broke voice control ("click Send" found nothing; WCAG 2.5.3, label in name). Forms Radiant and the shadcn registry's `form-actions` and `wizard-actions` blocks now set no `aria-label` on these buttons, so their accessible name is the label you see, the submitting label included.

    Breaking: `WizardActionsConfigSchema` drops the `previousAriaLabel`, `nextAriaLabel` and `submitAriaLabel` labels, and `FormActionsConfigSchema` drops `submitAriaLabel`. The schemas are strict, so a form that still sets them fails validation. Put the text you want read in the visible label instead. The progress region's `regionAriaLabel` stays, since no visible text names that region.

    Before:

    ```ts
    view: {
    	$type: 'card-wizard',
    	actions: { labels: { next: 'Next', nextAriaLabel: 'Go to next step', submit: 'Send', submitAriaLabel: 'Send application' } },
    }
    ```

    After:

    ```ts
    view: {
    	$type: 'card-wizard',
    	actions: { labels: { next: 'Next', submit: 'Send application' } },
    }
    ```

    A recipe block you wrote or copied (a registry block, or one from the docs examples) that reads `labels.submitAriaLabel`, `labels.nextAriaLabel` or `labels.previousAriaLabel` no longer type-checks: delete those `aria-label` attributes, or run `shadcn add` again for the recipes item you installed (such as `schema-engine-form-recipes`).

- [#549](https://github.com/schema-engine/schema-engine/pull/549) [`60f7941`](https://github.com/schema-engine/schema-engine/commit/60f7941a85a4d78b8f2c99e82b736140e0b28b82) Thanks [@andeeplus](https://github.com/andeeplus)! - Element contracts and rules take only counts and steps that make sense, and number fields hold to what they declare, as you type.

    - Every count is a whole number: `input-otp` `length` (1 or more), `arrayElements` `minItems` (0 or more) and `maxItems` (1 or more), `textarea` `rows` and `cols`, `drop-zone` `maxFiles` (1 or more) and `maxSize`/`minSize` (bytes, 0 or more), `select` `size`, the `value` of the `minLength`, `maxLength`, `minItems` and `maxItems` rules (0 or more), and the `precision` of `datetime` and `time` (-1 or more). The `step` of `number` and `slider` is above 0, the `debounce` and `cacheTTL` of `async` and the `autoDismiss` of `submission-alert` are 0 or more. A form config with a value outside these ranges, or a fraction where a whole number is required, now fails validation; use a value in range.
    - `validateForm` reports an element whose lower bound is above its upper one (`min` above `max`, `minLength` above `maxLength`, `minItems` above `maxItems`, `minSize` above `maxSize`, defaults included, so a slider's `min: 150` against its default `max` of 100) at the lower bound, since no value can meet both.
    - The value of `number` and `slider` holds to its `min`, `max` and `step`, as a native input does: the step grid starts at `min`, else at a `number`'s numeric `defaultValue`, else at 0, and a decimal step allows its rounding (0.3 is on a step of 0.1). A submission off the grid, such as 3 with `step: 2`, now fails with `valueMismatch`, and such a default is dropped with a warning. A `number` without `step` checks none.
    - `number` and `slider` derive `min`, `max` and `step` rules from those attributes, so a typed value out of range or off the grid gets a field issue before any submission, in every renderer: `{ type: 'step', params: { step, base } }`, `{ type: 'min', params: { min } }` or `{ type: 'max', params: { max } }`, with no English text, for `formatIssue` to word. `step` is a new built-in rule (`StepRuleSchema`: `value` above 0, `base` 0 when absent). A derived rule is the hard bound, merged as a list's `minItems` and `maxItems` are (`mergeDerivedRules`): an authored blocking rule as tight takes its place, with its own `message` and `id`, a looser one cannot relax it (both apply, and the console warns), and a `warning` rule adds advice on top.
    - An input registration can declare the rules it derives from its own keys, `derivedRules: (config) => DerivedRule[]`, which `validateForm` merges into the element's `rules`; the `number`, `slider` and `input-otp` contracts declare theirs, so a registration that spreads one keeps them with a schema of its own.
    - A `min`, `max` or `step` rule now passes an optional field left blank (`''`, `null` or no value), as HTML skips the range and step checks of an empty number input. Before, an authored `min` failed a blank optional field.
    - The complete-code rule of `input-otp` is worded by the issue formatter like any other rule: the element derives `{ $type: 'minLength', id: 'complete-code', value: length }` (`completeCodeRule`), so a partly filled code reports `{ type: 'minLength', ruleId: 'complete-code', params: { minLength } }` and has no English text. An authored `minLength` at least as long replaces it; a shorter one no longer does, and both apply. An authored `maxLength` or `pattern` rule no longer drops it. `incompleteMessage` stays the author's fallback text; without it or a `formatIssue` the issue shows no text, so to keep a visible text set `incompleteMessage` or word `ruleId: 'complete-code'` in `formatIssue`. The value of `input-otp` is at most `length` characters, and `InputOTPFieldConfigSchema` is a plain object schema again, which `z.extend` accepts.
    - `submission-alert` `autoDismiss` is milliseconds after a successful submission; unset or 0 keeps the alert.

- [#551](https://github.com/schema-engine/schema-engine/pull/551) [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3) Thanks [@andeeplus](https://github.com/andeeplus)! - A list's `minItems` and `maxItems` attributes are now checked, on `arrayElements` and on any container with `containerKind: 'array'`. Before, only explicit `minItems` and `maxItems` rules were checked, so a form whose list was below `minItems` submitted. Now validation reports `minItems` or `maxItems` at the list, and `engine.submissionSchema` rejects such a list, with `minItems` and `maxItems` in its JSON Schema. The attribute is the hard bound, which no rule loosens. A blocking rule of the same `$type` that is equal or tighter stands in for it, with its own `message` and `id`, so the list reports one issue. A looser one cannot relax it: the attribute still blocks, and the console warns once, naming the list. A `warning` rule adds a warning while the attribute still blocks. The submission schema holds the list to the same bound. A `maxItems` rule now passes a list that has no value.

    A list with no value now has no row fields, as an empty list already had none. Before, a required field inside the rows of such a list reported `required` at a path like `people.who`, which no control renders, so the form could not submit and showed nothing. Now nothing is reported inside it. To ask for at least one row, set `minItems: 1`, which reports at the list.

- [#514](https://github.com/schema-engine/schema-engine/pull/514) [`a8ea338`](https://github.com/schema-engine/schema-engine/commit/a8ea338904a5e6d8914c645eb1542b989caa91e0) Thanks [@andeeplus](https://github.com/andeeplus)! - The `required` rule counts whitespace-only text as empty, so `'   '` no longer passes a required field. There is no option to turn this off; an application that needs the old check can register its own `required` rule, since the last registration of a `$type` wins.

    `minLength` and `maxLength` take an optional `trim` that counts the text without its leading and trailing whitespace. It is off by default, since spaces matter in a password. No rule changes the submitted value.

    ```ts
    const bio = {
    	$type: 'textarea',
    	name: 'bio',
    	rules: [{ $type: 'required' }, { $type: 'minLength', value: 10, trim: true }],
    };
    ```

- [#551](https://github.com/schema-engine/schema-engine/pull/551) [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3) Thanks [@andeeplus](https://github.com/andeeplus)! - `required` on a boolean value now means `true`, as on a native required checkbox. Before, a required `checkbox` or `switch` left unticked (`false`) passed, so a required consent box could be submitted unticked. Now the field reports `required` and the form does not submit until it is ticked. This holds for every `false` a `required` field holds, so a custom input whose answer can be `false` (a yes or no toggle with boolean values) can no longer answer `required` with `false`: give it string or number values, or drop `required`. `false` is still a value for the `is_empty` and `is_not_empty` constraint operators and for `relate`.

- [#553](https://github.com/schema-engine/schema-engine/pull/553) [`5c060ce`](https://github.com/schema-engine/schema-engine/commit/5c060ce3be377fe7d58264e548782e61afc8dfb2) Thanks [@andeeplus](https://github.com/andeeplus)! - Send the `submit` action's metadata under `__metadata`, not `metadata`. The action added the context's `metadata` to the values under the key `metadata`, so a field named `metadata` was overwritten and never reached the server. Names that start with `__` are reserved for the engine (a field name or `payload` key cannot take one), so the two can no longer collide.

    Breaking: a server that read the action's timing reads `__metadata` instead, and a `transformData` that read `data.metadata` reads `data.__metadata`.

    Before:

    ```
    metadata.stepStartTime=1764950400000
    metadata.totalFormTime=1000
    metadata.userInteractions=5
    ```

    After:

    ```
    __metadata.stepStartTime=1764950400000
    __metadata.totalFormTime=1000
    __metadata.userInteractions=5
    ```

- [#552](https://github.com/schema-engine/schema-engine/pull/552) [`855fcb1`](https://github.com/schema-engine/schema-engine/commit/855fcb160d08d24870da11352f0a4b1086046cd7) Thanks [@andeeplus](https://github.com/andeeplus)! - Send files and nested values from the built-in `submit` action. It turned every non-file object into JSON text, so a drop zone's files arrived as `"[{}]"` and were lost. The action now sends the form's one wire format, `formDataEntries` (exported from `@schema-engine/forms`), the same entries the Forms Radiant native post sends: a nested value has a dotted name, a row an indexed one, a list of plain values or files repeats its name, and a `Date` is its ISO text. A boolean follows the native checkbox: `true` is `'on'` and `false` sends nothing. `null` and an empty list or object send nothing, since `FormData` cannot carry them.

    Breaking: a server that parsed the JSON text reads the entries instead. Before, `{ address: { street: 'Main' }, interests: ['a', 'b'], agreed: true }` was sent as the multipart fields:

    ```
    address={"street":"Main"}
    interests=["a","b"]
    agreed=true
    ```

    After:

    ```
    address.street=Main
    interests=a
    interests=b
    agreed=on
    ```

    The action's `metadata` object follows the same rule: `metadata.totalFormTime` and the rest, not one JSON entry.

    A 2xx answer is now a success whatever its body. The action read every success as JSON, so a 204 or a text answer failed the submission. `onSuccess` and the result's `data` get the parsed body when its content type is JSON, its text otherwise, and `undefined` when there is none.

    A failed submission also reads `application/problem+json` and any other `+json` error body: its message is the body's `error`, `message` or `detail` (the RFC 9457 explanation, as `fromProblemDetails` reads it), else the HTTP status. Only `application/json` was read before.

    Forms Radiant's native post now sends a `Date` value as its ISO text; it sent nothing for one before.

### Patch Changes

- [#537](https://github.com/schema-engine/schema-engine/pull/537) [`cba9997`](https://github.com/schema-engine/schema-engine/commit/cba9997df77aade300d8d5d55ad921c1c27302d4) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix two `async` rules on the same URL reading each other's verdict. The cache held a verdict keyed by `url` and payload only, so a rule with another `expectedResponse` or `message` was served the verdict the first rule's options produced, and rules with another `method` or `headers` shared an answer to a request they never made. The cache now holds the endpoint's answer, keyed by method, URL, headers and payload, and each rule reads it by its own options, so a rule whose request was already answered reuses that answer instead of asking again. A rule's `cacheTTL` is now the oldest cached answer it accepts, whichever rule cached it. Debounced rules of one field that replace each other share the answer the same way.

- [#528](https://github.com/schema-engine/schema-engine/pull/528) [`4d37a60`](https://github.com/schema-engine/schema-engine/commit/4d37a60eea7ca3a596260a92aa0f077c11dc70dc) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix the `async` rule serving one engine's cached answer to another. The answer cache was one per process, keyed by `url` and payload, so an engine whose `fetch` refuses or allowlists was served an answer another engine's `fetch` produced, without calling its own. Each `fetch` now has a cache of its own: an engine built with `createFormEngine({ fetch })` or a CSRF policy reads only answers its `fetch` produced, and engines on the global `fetch` share one cache.

- [#542](https://github.com/schema-engine/schema-engine/pull/542) [`93750c8`](https://github.com/schema-engine/schema-engine/commit/93750c8c28e611c817e9258f82766b287be5a34b) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix an `async` rule with `method: 'GET'` never sending the value. A GET request had no body and nothing in its URL, so the endpoint never received `value`, `dependsOn` or `extraPayload` and answered the same for every input. A GET rule now sends the value in the URL: the payload becomes query parameters on its `url` (`value=ada`, `dependsOn.email=...`, nested objects and arrays flattened to dotted keys), merged with the query the URL already has, where a payload key replaces a parameter of the same name. Other methods still send a JSON body.

- [#527](https://github.com/schema-engine/schema-engine/pull/527) [`539423d`](https://github.com/schema-engine/schema-engine/commit/539423d374dd511653d48e503064d43171d47ef2) Thanks [@andeeplus](https://github.com/andeeplus)! - On a required field that holds only whitespace, format rules (the `string` and `date` categories, such as `email` or a trimming `minLength`) skip that text, as they skip an empty field, so they report nothing beside `required`, whatever the order of the rules. Rules of other categories, such as `async`, still check it. A field without `required` still checks it, so `email` rejects `'   '` and a `minLength` with `trim` rejects ten spaces.

- [#530](https://github.com/schema-engine/schema-engine/pull/530) [`5a41371`](https://github.com/schema-engine/schema-engine/commit/5a4137158c0ae0a88703f8b45ad41f63ab26edea) Thanks [@andeeplus](https://github.com/andeeplus)! - The form runtime checks the values a form starts with, a field's own `defaultValue` and the rows a list starts with included, against what the form declares, as it already checked `defaultValues`. A config default the field refuses (a disabled option, or one it does not offer) is dropped with a warning that names the field, instead of starting the field with it and failing the submission with a `valueMismatch`. A dropped default of either source falls back to the other's when that one matches, and a list keeps its `defaultValues` rows as given; a list left without rows starts with none, not `minItems` of them. The warnings now read "The <source> of these fields do not match what the form declares and are dropped", and the error for a default that cannot be checked "could not be checked and are dropped".

- [#512](https://github.com/schema-engine/schema-engine/pull/512) [`e5f0604`](https://github.com/schema-engine/schema-engine/commit/e5f060409e25b98825d954d4fae2f2d4f9f9d55b) Thanks [@andeeplus](https://github.com/andeeplus)! - The value of a `select`, `combobox`, `radio` and `checkbox-group` holds only options that are not `disabled`, as a native select does not submit one: `engine.submissionSchema` refuses a disabled option, so a submission with one fails and a `defaultValues` entry naming one is dropped with a warning. A field whose every option is disabled accepts no option.

- [#529](https://github.com/schema-engine/schema-engine/pull/529) [`5ba3cb9`](https://github.com/schema-engine/schema-engine/commit/5ba3cb90807951d49918647c3c41f7fb5fc05a22) Thanks [@andeeplus](https://github.com/andeeplus)! - `submissionSchema` and `ValuesOf` leave out an object with nothing to submit: the `meta` of a static element named `meta.send` no longer comes back as `meta: {}`, and a named group of only static elements is dropped instead of kept as an empty object. A named container with no children holds no value: `ValuesOf` no longer types it as an empty object. The JSON Schema, and so the agent tool's input schema, has no property for the `meta` object or the group.

- [#552](https://github.com/schema-engine/schema-engine/pull/552) [`e9da839`](https://github.com/schema-engine/schema-engine/commit/e9da83981d600bcb831b37cdb399d9502cb984a0) Thanks [@andeeplus](https://github.com/andeeplus)! - Read the dotted names of a `gtm_event` action's `includeFormData` as paths. A name such as `address.street` was looked up as a top-level key of the nested values and silently left out; it now sends the value at that path, keyed by the name as written.

- [#538](https://github.com/schema-engine/schema-engine/pull/538) [`70aaa7e`](https://github.com/schema-engine/schema-engine/commit/70aaa7e19b14c1fe0b2e306562f430b910abc01d) Thanks [@andeeplus](https://github.com/andeeplus)! - A Forms Radiant form rendered on the server no longer shows a default that the browser then drops: a field's `defaultValue` naming a disabled option, a `defaultValues` entry the field refuses, or the `minItems` rows seeded from such a child default. The server render and its hydration payload start from the same checked values as the form runtime. `@schema-engine/forms` exports `collectStartValues(engine, config, defaults)`, the values `createFormRuntime` starts its container with, for a renderer that renders a form before its runtime exists.

- [#515](https://github.com/schema-engine/schema-engine/pull/515) [`4e98530`](https://github.com/schema-engine/schema-engine/commit/4e98530647551db5728b507e740a277ed8e354a9) Thanks [@andeeplus](https://github.com/andeeplus)! - Document how a server keeps the `async` rule from requesting the URL a form author wrote: pass `createFormEngine({ fetch })` a function that allowlists hosts or refuses every request, or register an `async` rule of your own in `validations`, which replaces the built-in one. A refused request means the rule could not run, so the submission does not pass: `container.submit()` rejects with a `FormValidationFailure` (`reason: 'unavailable'`) and on the last step the runtime's `submit()` returns `'failed'` with a `validationFailed` failure. No code change.

- [#541](https://github.com/schema-engine/schema-engine/pull/541) [`59acf52`](https://github.com/schema-engine/schema-engine/commit/59acf5242217eabba089918b91b6b6316e17a85c) Thanks [@andeeplus](https://github.com/andeeplus)! - `collectStartValues(engine, config, defaults)` treats `defaults` of `null` as no defaults, as it does `undefined`. Forms Radiant passes its `defaultValues` element property, which is `null` when unset, and every form rendered without `defaultValues` logged "The defaultValues of these fields do not match what the form declares and are dropped: '(form)': Expected an object."

- [#529](https://github.com/schema-engine/schema-engine/pull/529) [`5c1893d`](https://github.com/schema-engine/schema-engine/commit/5c1893d98a0f0a68802909fb3debd77f37137b9f) Thanks [@andeeplus](https://github.com/andeeplus)! - `submissionSchema` leaves out an array whose rows hold no value, such as one whose only child is a static element, whose children are all static or that has none: it no longer accepts any row and returns it as submitted, and its JSON Schema has no property for it. `ValuesOf`, which typed those rows `never`, leaves it out too.

- [#513](https://github.com/schema-engine/schema-engine/pull/513) [`f4ecb29`](https://github.com/schema-engine/schema-engine/commit/f4ecb290eab7e2f3539a1f53b968513556b51457) Thanks [@andeeplus](https://github.com/andeeplus)! - `submissionSchema` leaves out a named element whose registration declares no `value`, such as a submit button made with `defineStatic`: `onSubmit` no longer receives a value posted at that name, which is dropped like any key no field declares. The JSON Schema, and so the agent tool's input schema, has no property for it. This matches `ValuesOf`, which already left such an element out.

- [#512](https://github.com/schema-engine/schema-engine/pull/512) [`9316fa7`](https://github.com/schema-engine/schema-engine/commit/9316fa7d88a1f6a3b2135eed5c83053f5aa9a810) Thanks [@andeeplus](https://github.com/andeeplus)! - The value of a `select` or `combobox` with `multiple`, and of a `checkbox-group`, holds each option once: `engine.submissionSchema` refuses a list that repeats a value with an issue at the list, and its JSON Schema says `uniqueItems: true`.
- Updated dependencies [[`87087fc`](https://github.com/schema-engine/schema-engine/commit/87087fc0f66518e44becee4ad719cb04e3a8d245)]:
    - @schema-engine/layout@0.8.0
    - @schema-engine/actions@0.8.0
    - @schema-engine/registry@0.8.0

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
