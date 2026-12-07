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

- [#595](https://github.com/schema-engine/schema-engine/pull/595) [`a736e9e`](https://github.com/schema-engine/schema-engine/commit/a736e9ed272a770ac600c4e71b696fd3fbd63363) Thanks [@andeeplus](https://github.com/andeeplus)! - - An option of `radio`, `checkbox-group`, `select` and `combobox` takes an optional `description`, text about the option read after its label: `ChoiceOptionSchema` gains the key. Before, a `description` on an option was dropped without a word. The value reads only `value` and `disabled`, so it is unchanged.
    - The shadcn registry's `radio` and `checkbox-group` (Base UI, Radix and React Aria) render an option's `description` under its label, linked by `aria-describedby` to that option's control, so the label alone stays its name. `select` and `combobox` render it in the listbox option, and the trigger or input shows the label only. Re-run `shadcn add` to update the copied widgets. Forms Radiant does not render `description` yet.

- [#562](https://github.com/schema-engine/schema-engine/pull/562) [`f078311`](https://github.com/schema-engine/schema-engine/commit/f078311a1498eccdb9a5666bf851906cee5c3f23) Thanks [@andeeplus](https://github.com/andeeplus)! - Keep an `async` rule's `extraPayload` from replacing the field's value. A key `value` or `dependsOn` in `extraPayload` overwrote the value the field holds or the dependency values the rule resolved, so the endpoint checked the authored constant instead of what the user typed. `AsyncRuleSchema` now refuses such a key, and a dotted name under either (`dependsOn.email`, which a `GET` query sends under the same name), so `validateForm` reports it at `rules.<n>.extraPayload.<key>` and the validation registry's `check` refuses the rule; a rule that reaches `createSchema` unchecked drops the key, for every method. Breaking: a config whose `extraPayload` has such a key no longer validates. Rename the key in `extraPayload` and read it under its new name on the server.

- [#534](https://github.com/schema-engine/schema-engine/pull/534) [`87fc176`](https://github.com/schema-engine/schema-engine/commit/87fc176b269f2c3f3979547bec7a61ecb1e36871) Thanks [@andeeplus](https://github.com/andeeplus)! - `FormStateContainer.checkValidity` takes optional `paths`: the silent check of those fields and what is below them (`[]` is nothing and passes), as `validate(paths)` reads them. The runtime asks it for one field to know `field.valid` of a `field_commit`. Breaking for a container of your own that implements `FormStateContainer`: narrow the check it already does to `paths`; one that ignores `paths` answers for the whole form, so `field.valid` would be false for a commit whenever any other field is invalid.

    Before:

    ```ts
    class MyContainer implements FormStateContainer {
    	checkValidity(): Promise<boolean> {
    		return this.validateAll();
    	}
    }
    ```

    After:

    ```ts
    class MyContainer implements FormStateContainer {
    	checkValidity(paths?: readonly string[]): Promise<boolean> {
    		return paths ? this.validatePaths(paths) : this.validateAll(); // [] is nothing: it passes
    	}
    }
    ```

- [#592](https://github.com/schema-engine/schema-engine/pull/592) [`2c016a9`](https://github.com/schema-engine/schema-engine/commit/2c016a9ddb83a8684ade03834db7c244550f27df) Thanks [@andeeplus](https://github.com/andeeplus)! - The options of every choice element (`select`, `radio`, `checkbox-group`, `combobox`) come from one shared schema, `ChoiceOptionsSchema`, a list of `ChoiceOptionSchema`, both exported from `@schema-engine/forms/default-elements` for a custom choice element to reuse. `SelectOptionSchema`, `RadioOptionSchema`, `CheckboxGroupOptionSchema` and `ComboboxOptionSchema` are now that one schema.

    It refuses an option whose `value` is `''`, with the issue `forms/empty-option-value` (`{}`) at the `value`, and an option whose `value`, compared as text, repeats an earlier option's, with `forms/duplicate-option-value` (`{ value }`) at the later option's `value`. A control keys its options by their value as text, so a repeat broke selection and an empty value could never show as chosen.

    Breaking: a config with such an option no longer validates. Before, both were accepted:

    ```json
    {
    	"$type": "select",
    	"name": "size",
    	"options": [
    		{ "value": "", "label": "Pick one" },
    		{ "value": 1, "label": "S" },
    		{ "value": "1", "label": "Small" }
    	]
    }
    ```

    After, `validateForm` refuses it at `options[0].value` (`forms/empty-option-value`) and at `options[2].value` (`forms/duplicate-option-value`, `{ value: "1" }`). Leave the placeholder to `placeholder` and give each option its own value.

- [#606](https://github.com/schema-engine/schema-engine/pull/606) [`ed20c36`](https://github.com/schema-engine/schema-engine/commit/ed20c36e05e0d1eb909ab53c03a60efd9a993d8d) Thanks [@andeeplus](https://github.com/andeeplus)! - `choiceOptions(optionSchema)`, exported from `@schema-engine/forms/default-elements`, builds the `options` list of a choice element from an option schema of your own, with the duplicate-value check of `ChoiceOptionsSchema` (`forms/duplicate-option-value`, values compared as text). A custom choice element whose options take another key passes `z.extend(ChoiceOptionSchema, { image: z.string() })`, which stays strict and keeps the `forms/empty-option-value` check. `ChoiceOptionsSchema` is now `choiceOptions(ChoiceOptionSchema)` and is unchanged.

- [#587](https://github.com/schema-engine/schema-engine/pull/587) [`32a0ba4`](https://github.com/schema-engine/schema-engine/commit/32a0ba4c3b52aea6377d88cb3d272f84695fe671) Thanks [@andeeplus](https://github.com/andeeplus)! - The config issues `validateForm` and `safeValidateForm` find themselves, and a rule handler that throws while it is built, carry a stable `code` and the offending data as `params`, as a schema's and the registry's issues already did, so a host can word a config refusal in its own language instead of matching the English `message`, which stays the default:

    | `code`                               | `params`                                                           |
    | ------------------------------------ | ------------------------------------------------------------------ |
    | `forms/reserved-segment`             | `{ segment, name }` on a name, `{ segment, key }` on a payload key |
    | `forms/digit-segment`                | `{ segment, name }`                                                |
    | `forms/payload-names-field`          | `{ key }`                                                          |
    | `forms/duplicate-step-id`            | `{ id }`                                                           |
    | `forms/duplicate-element-id`         | `{ id }`                                                           |
    | `forms/duplicate-rule-id`            | `{ id }`                                                           |
    | `forms/first-step-constraints`       | `{}`                                                               |
    | `forms/step-constraint-source`       | `{ step, field }`                                                  |
    | `forms/unresolved-constraint-source` | `{ field, operator, resolved }`                                    |
    | `forms/constraint-kind`              | `{ field, operator, kind, use }`                                   |
    | `forms/constraint-value`             | `{ field, operator, value }`                                       |
    | `forms/constraint-text-value`        | `{ field, operator, value }`                                       |
    | `forms/contradictory-bounds`         | `{ type, lowerKey, lower, upperKey, upper }`                       |
    | `forms/no-child-path`                | `{ type }`                                                         |
    | `forms/rule-not-built`               | `{ type, reason }`                                                 |
    | `forms/no-steps`                     | `{}`                                                               |
    | `forms/foreign-normalized`           | `{ formId }`                                                       |

    `forms/reserved-segment` covers a field name segment or payload key that starts with `__` (such as `__metadata`), `__proto__`, `constructor`, `prototype` and, in a name, `$`; an all-digit name segment is `forms/digit-segment`. `FormConfigIssueParams` types the `params` of each code, `FormConfigIssueCode` is the union of the codes, and `FormConfigIssue` narrows an issue's `params` by its `code`.

    Breaking: before, these issues had no `code` and no `params`; code that read an absent `code` as "the engine found it" reads the `forms/` prefix instead.

- [#588](https://github.com/schema-engine/schema-engine/pull/588) [`86389f3`](https://github.com/schema-engine/schema-engine/commit/86389f39c0fc22e14530de84af24e805ed9f1828) Thanks [@andeeplus](https://github.com/andeeplus)! - Add `hoist: 'repeated'` to `generateFormConfigSchema()`, to define every subschema the form config JSON Schema repeats once. By default the document defines each element (`element:<type>`), the `validation-rule` union and the shared subschemas (`grid-item`, `grid-item-breakpoint`, `grid-layout`, `grid-layout-breakpoint`, `constraint`) and writes every other repeat in full, such as each element's option list and label, text and boolean keys. With the option, every subschema the document would write more than once is a definition, referred to by `$ref` wherever it was written, when that makes the document shorter. It applies to `io: 'input'` and `'output'`; the converters of `getFormConfigStandardSchema()` take it as `libraryOptions: { hoist: 'repeated' }`. All 18 default elements export as 47 KB with it and 70 KB without (`draft-2020-12`, `io: 'input'`; 50 KB and 71 KB for `draft-07`). The document accepts exactly what it does without the option, for every target, and the collection is unchanged. Any other `hoist` value throws.

    A new definition is named after its content, `<hint>-<hash>`: the hint is its `title` or `type` (`string-fq7w5uw6`, `object-5gj6djbv`, `schema-...` with neither), the hash that of its JSON. A definition keeps its name while its content is unchanged, whatever order the elements are registered in and whatever else the catalog adds, so two exports diff by what changed; a subschema that lists the elements, such as a container's child union, changes when an element is added, and its name with it.

    The option is off by default because a tool that reads the document by path then follows a `$ref` almost everywhere, for example to an element's `label`, which may be `{ "$ref": "#/$defs/string-..." }`, and to a container's `elements.items`, the union of the elements it accepts, which is a `$ref` when two containers accept the same elements. Turn it on where the size of the document matters more than reading it by path.

- [#569](https://github.com/schema-engine/schema-engine/pull/569) [`0555505`](https://github.com/schema-engine/schema-engine/commit/0555505f0abe3e7e60522570a05110196e5f6a08) Thanks [@andeeplus](https://github.com/andeeplus)! - Define the subschemas every element shares once in the JSON Schema export. `generateFormConfigSchema()` wrote an element's `grid` (with each of its six breakpoints) and its `constraints` in full in every element, which made most of the document: three default elements exported as 103 KB. They are now definitions, referred to by `$ref` wherever they are used: `grid-item`, `grid-item-breakpoint`, `grid-layout` (the form's and a step's `grid`), `grid-layout-breakpoint` and `constraint`. The same three elements export as 37 KB, and all 18 default elements as 70 KB instead of 416 KB. References take the form each target uses (`$defs`, `definitions`, an `allOf` around a `$ref` with a sibling), and the document accepts exactly what it did. `generateJSONSchemaCollection()` lists the five as entries, as it lists `validation-rule`.

    Breaking: a tool that reads the exported document by path follows the `$ref`, and code that walks `generateJSONSchemaCollection().schemas` expecting only registration ids (`element:`, `action:`, ...) meets the five new entries.

    Before:

    ```json
    "element:input": { "properties": { "grid": { "description": "Grid positioning configuration", "type": "object", "properties": { "area": { ... } } } } }
    ```

    After:

    ```json
    "element:input": { "properties": { "grid": { "description": "Grid positioning configuration", "$ref": "#/$defs/grid-item" } } },
    "grid-item": { "type": "object", "properties": { "area": { ... } } }
    ```

- [#557](https://github.com/schema-engine/schema-engine/pull/557) [`8c4ab59`](https://github.com/schema-engine/schema-engine/commit/8c4ab59bb24e8ec05805bfa367e239dbcd647390) Thanks [@andeeplus](https://github.com/andeeplus)! - Breaking: `GDPRConsent` stores consent only: `saveDraft`, `loadDraft` and `clearDraft` are removed, and revoking consent no longer lets a save already past its consent check leave a draft behind.

    The consent tool's draft calls read and wrote at once, outside the order `auto_save` and `reset` keep, and at `autosave_<formId>` even when the registrations used a custom `getStorageKey`, so a draft read on mount could miss a save still writing, and a draft written or cleared through the tool could be overwritten or left behind. Drafts now have one API: `auto_save` writes them, `reset` removes them, and `loadDraft(storage, key)` from `@schema-engine/forms` reads them in order.

    `revokeConsent()` removed the tracked drafts at once, but a save whose consent check had already passed could still write afterwards. Now an `auto_save` whose `shouldSave` answers with a boolean writes in the same step as the check, and revoking consent also removes each draft key with a save still pending in the order of a `localStorage` adapter over that storage once that save finishes, including a key it writes for the first time. Pass one adapter per Web Storage to the actions and `loadDraft`, as `createBrowserActionRegistrations` does with `localStorageAutoSaveStorage`.

    Before:

    ```tsx
    const [draft] = useState(() => GDPRConsent.loadDraft('contact'));
    ```

    After, as an action on `form_mount`:

    ```ts
    import { getAutoSaveDraftStorageKey, loadDraft } from '@schema-engine/forms';
    import { localStorageAutoSaveStorage } from '@schema-engine/forms/browser';

    const draft = await loadDraft(localStorageAutoSaveStorage, getAutoSaveDraftStorageKey(context.formId));
    ```

    `loadDraft` does not ask for consent, as `GDPRConsent.loadDraft` did; without consent there is no draft to read, since `auto_save` writes none and revoking removes them. A `GDPRConsent.saveDraft` or `clearDraft` call becomes an `auto_save` or `reset` action.

- [#558](https://github.com/schema-engine/schema-engine/pull/558) [`679d489`](https://github.com/schema-engine/schema-engine/commit/679d48963ea1996c12af0e0ad2f1e23c86d2eaa1) Thanks [@andeeplus](https://github.com/andeeplus)! - Constraint operators each have one meaning, and lists have their own operators: `in` and `not_in` (one value is one of a list, SQL `IN`), `contains_any` (a list holds at least one of a list, Postgres `&&`) and `contains_all` (a list holds every item of a list, Postgres `@>`). `contains` asks whether text holds a substring or a list holds an item, and `equals` compares like with like, two lists being equal when they hold the same items in any order. Items compare strictly, with no coercion, and every `not_` operator is the exact opposite of its positive operator.

    Breaking: rewrite the constraints whose meaning changed. Before:

    ```ts
    { field: 'inquiryType', operator: 'contains', value: ['sales', 'partnership'], $type: 'show' }
    { field: 'role', operator: 'not_contains', value: ['admin'], $type: 'hide' }
    { field: 'interests', operator: 'equals', value: 'sports', $type: 'show' } // a checkbox group holding ['sports']
    ```

    After:

    ```ts
    { field: 'inquiryType', operator: 'in', value: ['sales', 'partnership'], $type: 'show' }
    { field: 'role', operator: 'not_in', value: ['admin'], $type: 'hide' }
    { field: 'interests', operator: 'contains', value: 'sports', $type: 'show' } // holds whatever else is chosen
    ```

    No operator reads a one-item list as its item any more, so `equals: 'sports'` held for `['sports']` and not for `['sports', 'music']`; `contains: 'sports'` holds for both. `validateForm` refuses the configs whose meaning changed: `contains` or `not_contains` with a list (the issue names `in` or `not_in`), and, on a field whose registration says it holds a list (a checkbox group, a multiple select, an array of rows), `equals` or `not_equals` with one value (the issue names `contains` or `not_contains`), `in`, `not_in` and the comparisons. It also refuses `contains_any`, `contains_all`, and `equals` or `not_equals` with a list, on a one-value field; `contains` on a number or boolean field; `greater_than` and `less_than` on a boolean field; on an array of record rows, every operator but `is_empty`, `is_not_empty` and `equals: []`, since a record is never an item; and a `value` no source could match (a list operator with one value, an object, `greater_than: 'abc'`). The constraint schema and its JSON Schema say which kind of `value` each operator takes, and an element whose own schema accepts any `constraints` is held to it too.

    `validateForm` also refuses a `value` its source field could never hold, checked against the field's own value schema (the registration's `value`, as the submission schema reads it): `equals: 'true'` on a checkbox, which holds a boolean, `in: ['golf']` on a select with no `golf` option, or `contains: 'golf'` on a checkbox group without it. An empty value passes where it is compared with the field's whole value (`''` or `null` for `equals` and `not_equals`, an `''` item of `in` and `not_in`), and a field whose value schema cannot answer is not checked. And it warns, once per form, for a constraint whose `field` resolves to no field the form declares; it is a warning, since a host may render such a field itself.

    Constraint `field` takes a root anchor: `$.country` names the top-level `country` from inside a group or an array row, which a bare name (a sibling) and a dotted name (a path from the root, so never a top-level name) cannot. Cross-field validation references take it too. `validateForm` now refuses a field name with a `$` segment, such as `$` or `address.$`; values and payload keys may still use `$`.

    ```ts
    // inside the field set `address`, reading the top-level `country`
    { field: '$.country', operator: 'equals', value: 'CH', $type: 'show' }
    ```

    One change `validateForm` cannot catch, since `contains` is valid on a list field: `contains: 'sp'` held for `['sports']` as a substring of the unwrapped item, and now asks for the item `'sp'`.

    Edge results that changed: `not_contains` holds for an object source value, and checks a source list of any length item by item, as the opposite of `contains`; `contains` no longer reads a number as text, so `contains: '2'` does not hold for `123`; and `greater_than` and `less_than` hold only for a number or text that reads as one, so `''`, `null` and `[]` are no longer read as `0` and `less_than: 18` no longer holds for an empty field.

- [#611](https://github.com/schema-engine/schema-engine/pull/611) [`98c70a4`](https://github.com/schema-engine/schema-engine/commit/98c70a428aab7803d90a53e425e40240b3b69cd5) Thanks [@andeeplus](https://github.com/andeeplus)! - Constraints take `greater_than_or_equal` and `less_than_or_equal`, the inclusive forms of `greater_than` and `less_than`. "4 stars or more" on a rating with half stars was `greater_than: 3`, which also held for `3.5`; it is now `greater_than_or_equal: 4`.

    ```ts
    { field: 'rating', operator: 'greater_than_or_equal', value: 4, $type: 'show' }
    ```

    They read values as the other comparisons do: a number, or text that reads as one, on either side, so an empty field holds for neither. `validateForm` refuses them where it refuses the other comparisons (on a list field, a boolean field or an array of records, and with a `value` that is not a number), and the constraint's JSON Schema lists them. A host that keeps a list of every operator, such as a form builder's operator picker checked against the contract, adds both to it.

- [#578](https://github.com/schema-engine/schema-engine/pull/578) [`b8507a3`](https://github.com/schema-engine/schema-engine/commit/b8507a39faf9a25306f484f931e1f04d7d4e0efc) Thanks [@andeeplus](https://github.com/andeeplus)! - Add `setValues(values)` to the form state container: it replaces every value with a whole tree, such as the JSON body a browser posted, as `setValue` replaces one branch. It makes the rows the tree's arrays hold, with ids, so a server no longer has to write a posted body key by key, which `setValue('rows.0.name', …)` refused before row 0 existed. A key with a reserved segment, at any depth, is not written: `setValues` returns it as `{ path, reason: 'reserved-segment' }` (`FormValueRefusal`) instead of throwing, so a server can answer it as a validation result.

    Breaking for a container of your own that implements `FormStateContainer`: add `setValues`. The conformance suite checks it.

    Before:

    ```ts
    container.setValue('rows.0.name', 'a'); // throws: 'rows' has 0 rows
    ```

    After:

    ```ts
    const refused = container.setValues({ rows: [{ name: 'a' }] }); // []
    container.getSnapshot().rowIds.rows; // one id, for the row it made
    ```

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Breaking: the `offset` of `minDate` and `maxDate` is at most 100000 either way. A larger one made the rule throw on every check, past the dates JavaScript holds. A bound past the year 9999 or before the year 0 is now written whole in the issue's `params`, in the expanded ISO form (`+012026-06-15`), where it was cut to `+012026-06`. To migrate, keep `offset` within 100000 `unit`s.

- [#605](https://github.com/schema-engine/schema-engine/pull/605) [`d2cce45`](https://github.com/schema-engine/schema-engine/commit/d2cce457b7cf45e64135ee7f282a773500373bec) Thanks [@andeeplus](https://github.com/andeeplus)! - Add the `minDate` and `maxDate` validation rules, which bound an ISO date by today: `{ $type: 'maxDate', offset: -1 }` is a date in the past, `{ $type: 'minDate', offset: 1 }` from tomorrow, and `{ $type: 'maxDate', offset: -18, unit: 'years' }` at least 18 years ago. `offset` is a whole number (0 when absent) of `unit`s (`days`, the default, `months` or `years`), and both bounds are inclusive. Today is the calendar date in the rule's `timeZone`, an IANA name, and in UTC when it sets none, so the browser and the server agree; an unknown `timeZone` fails the form config with `forms/invalid-time-zone`. A month or year offset clamps the day to the last of its month, so 29 February minus 18 years is 28 February. An empty value passes, and so does a value that is not an ISO date, which the `date` rule reports. The issue's `params` are `{ min }` or `{ max }`, the ISO date of the bound, with `offset` and `unit`.

    A host that keeps a list of every rule type, such as a message catalog checked against the engine's rules, adds `minDate` and `maxDate` to it.

- [#503](https://github.com/schema-engine/schema-engine/pull/503) [`82c66fb`](https://github.com/schema-engine/schema-engine/commit/82c66fb181451921308d9a049e3e7a4073aa416e) Thanks [@andeeplus](https://github.com/andeeplus)! - `form_change` takes `debounce`, and `auto_save` uses it: it now answers `{ trigger: 'form_change', debounce: 800 }` by default, so it saves once the user stops changing values instead of on every change, and a slower earlier save can no longer land after a newer one. `AutoSaveStorage.save(key, data, options?)` receives `options.signal`, which aborts when a newer save supersedes the run or the form is reset.

    The runtime starts pending debounced work before `step_leave`, before `form_submit_start` and when the form unmounts, without waiting for it (a slow save never blocks Next, and the entry's lane keeps the order), drops it on a reset, and reports its result to `onActionResults` under `form_change`. The JSON Schema export lists `debounce` on the `form_change` item.

    Before:

    ```ts
    const storage: AutoSaveStorage = { save: (key, data) => remote.put(key, data), load, remove };
    // auto_save wrote on every change; saves could settle out of order
    ```

    After:

    ```ts
    const storage: AutoSaveStorage = {
    	save: (key, data, options) => remote.put(key, data, { signal: options?.signal }),
    	load,
    	remove,
    };
    // auto_save writes 800 ms after the last change; set `triggers: ['form_change']` on an entry to save on every change
    ```

    `auto_save` and `form_submit` rethrow the `AbortError` of their own signal, also one from another realm, so the run is cancelled and not a failure.

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Breaking: `validateForm` refuses an authored rule that takes the id of a rule the element derives without taking its place, such as `{ $type: 'pattern', id: 'complete-code' }` on an `input-otp`. The normalized form held two rules with one id and failed when validated again. The issue is `forms/duplicate-rule-id` at the authored rule. To migrate, give that rule another id, or make it a `minLength` at least as long as the code, which replaces the complete-code rule.

- [#577](https://github.com/schema-engine/schema-engine/pull/577) [`be50cac`](https://github.com/schema-engine/schema-engine/commit/be50cacedade81b7507b5236c5f72a8d0fece0af) Thanks [@andeeplus](https://github.com/andeeplus)! - `validateForm` refuses a field name with an all-digit segment, such as `line.0` or `2024`: a path reads such a segment as a row index, so `setValue('line.0', …)` could never reach the field. The form state container now throws a `FormPathError` (exported from `@schema-engine/forms/state-container`) for a path it refuses, with the `path` and a `reason`, `'reserved-segment'` or `'missing-row'`, so a server that writes the keys of a posted body can catch a refused key and answer with a validation result. The message is unchanged, and the error is still an `Error`.

    Breaking: rename a field whose name has an all-digit segment.

    Before:

    ```ts
    { $type: 'input', name: 'line.0' } // accepted, and no write could reach it
    try {
    	container.setValue('__proto__', 1);
    } catch (error) {
    	// a plain Error: only the message says what was wrong
    }
    ```

    After:

    ```ts
    { $type: 'input', name: 'line_0' } // an all-digit segment is refused
    try {
    	container.setValue('__proto__', 1);
    } catch (error) {
    	if (error instanceof FormPathError) error.reason; // 'reserved-segment'
    }
    ```

    The values of a passed `submit()` keep `Object.prototype`, like `snapshot.values`: test a key with `Object.hasOwn(values, key)`, since `in` also finds `toString` and the other members of `Object.prototype`.

- [#556](https://github.com/schema-engine/schema-engine/pull/556) [`9f7e782`](https://github.com/schema-engine/schema-engine/commit/9f7e7822c9ed508e37253c688727585adf81f271) Thanks [@andeeplus](https://github.com/andeeplus)! - `form_change` actions wait until the `form_mount` actions have settled, and `loadDraft` reads a draft in order with its saves, so a draft restored on mount is no longer overwritten.

    An action that restored the draft on `form_mount` raced `auto_save`: a visitor who typed while a slow draft was loading, then paused past the debounce, had the stored draft overwritten before the restore read it, and the earlier draft was lost. Now `form_change` waits for `form_mount`, as a store waits for its rehydration. A change made meanwhile is not lost: once `form_mount` settled, one `form_change` reports every path that changed since, with the values current then, and a debounced entry waits for quiet from there. A form whose actions, and those of the step it mounts on, include no `form_mount` does not wait. The change is reported to the `form_change` actions of the step current when the wait ends. Every `form_mount` action holds the wait, so keep them short and give a remote load a timeout: one that never settles stops `form_change` for the life of the form. A `form_mount` cut by an unmount (StrictMode, a DOM move of a Radiant form) keeps the wait until its retry on the next mount settled. A form removed for good before then reports nothing to `form_change`, so the draft it was restoring stays as it was.

    `loadDraft(storage, key)` reads the draft once every save and removal of the key started earlier has settled, and a later save waits for the read. Give it the storage object `autoSavePlugin` was given (`localStorageAutoSaveStorage` from `@schema-engine/forms/browser` when `createBrowserActionRegistrations` got none) and its key, `getAutoSaveDraftStorageKey(formId)` or the result of your `getStorageKey`. A synchronous `load`, such as the browser storage's, still runs at once when nothing is pending; the result comes as a promise.

    Before:

    ```ts
    // restore on form_mount; auto_save could write over the draft before this read it
    const draft = await storage.load(getAutoSaveDraftStorageKey(formId));
    ```

    After:

    ```ts
    // form_change waits for this action, and the read waits for a save of the key still writing
    const draft = await loadDraft(storage, getAutoSaveDraftStorageKey(formId));
    ```

- [#549](https://github.com/schema-engine/schema-engine/pull/549) [`60f7941`](https://github.com/schema-engine/schema-engine/commit/60f7941a85a4d78b8f2c99e82b736140e0b28b82) Thanks [@andeeplus](https://github.com/andeeplus)! - Element contracts and rules take only counts and steps that make sense, and number fields hold to what they declare, as you type.

    - Every count is a whole number: `input-otp` `length` (1 or more), `arrayElements` `minItems` (0 or more) and `maxItems` (1 or more), `textarea` `rows` and `cols`, `drop-zone` `maxFiles` (1 or more) and `maxSize`/`minSize` (bytes, 0 or more), `select` `size`, the `value` of the `minLength`, `maxLength`, `minItems` and `maxItems` rules (0 or more), and the `precision` of `datetime` and `time` (-1 or more). The `step` of `number` and `slider` is above 0, the `debounce` and `cacheTTL` of `async` and the `autoDismiss` of `submission-alert` are 0 or more. Breaking: a form config with a value outside these ranges, or a fraction where a whole number is required, now fails validation; use a value in range.
    - `validateForm` reports an element whose lower bound is above its upper one (`min` above `max`, `minLength` above `maxLength`, `minItems` above `maxItems`, `minSize` above `maxSize`, defaults included, so a slider's `min: 150` against its default `max` of 100) at the lower bound, since no value can meet both.
    - The value of `number` and `slider` holds to its `min`, `max` and `step`, as a native input does: the step grid starts at `min`, else at a `number`'s numeric `defaultValue`, else at 0, and a decimal step allows its rounding (0.3 is on a step of 0.1). A value off the grid, such as 3 with `step: 2`, is now refused (at the field, by the `step` rule below) and `submissionSchema` refuses it on a server, and such a default is dropped with a warning. A `number` without `step` checks none.
    - `number` and `slider` derive `min`, `max` and `step` rules from those attributes, so a typed value out of range or off the grid gets a field issue before any submission, in every renderer: `{ type: 'step', params: { step, base } }`, `{ type: 'min', params: { min } }` or `{ type: 'max', params: { max } }`, with no English text, for `formatIssue` to word. `step` is a new built-in rule (`StepRuleSchema`: `value` above 0, `base` 0 when absent). A derived rule is the hard bound, merged as a list's `minItems` and `maxItems` are (`mergeDerivedRules`): an authored blocking rule as tight takes its place, with its own `message` and `id`, a looser one cannot relax it (both apply, and the console warns), and a `warning` rule adds advice on top.
    - An input registration can declare the rules it derives from its own keys, `derivedRules: (config) => DerivedRule[]`, which `validateForm` merges into the element's `rules`; the `number`, `slider` and `input-otp` contracts declare theirs, so a registration that spreads one keeps them with a schema of its own.
    - A `min`, `max` or `step` rule now passes an optional field left blank (`''`, `null` or no value), as HTML skips the range and step checks of an empty number input. Before, an authored `min` failed a blank optional field.
    - The complete-code rule of `input-otp` is worded by the issue formatter like any other rule: the element derives `{ $type: 'minLength', id: 'complete-code', value: length }` (`completeCodeRule`), so a partly filled code reports `{ type: 'minLength', ruleId: 'complete-code', params: { minLength } }` and has no English text. An authored `minLength` at least as long replaces it; a shorter one no longer does, and both apply. An authored `maxLength` or `pattern` rule no longer drops it. `incompleteMessage` stays the author's fallback text; without it or a `formatIssue` the issue shows no text. Breaking: to keep a visible text, set `incompleteMessage` or word `ruleId: 'complete-code'` in `formatIssue`. The value of `input-otp` is at most `length` characters, and `InputOTPFieldConfigSchema` is a plain object schema again, which `z.extend` accepts.
    - `submission-alert` `autoDismiss` is milliseconds after a successful submission; unset or 0 keeps the alert.

- [#585](https://github.com/schema-engine/schema-engine/pull/585) [`04d5ed7`](https://github.com/schema-engine/schema-engine/commit/04d5ed77324d25c6b856b8fdce6c9b23cd05fe8e) Thanks [@andeeplus](https://github.com/andeeplus)! - An empty plain object `{}` is empty: the `required` rule refuses it, `is_empty` holds for it, the `relate` assertions count it as unfilled and an `async` rule skips it, as each already did for `[]`. Only a plain record with no own key counts; a `Date`, a `File` or a class instance is a value. A required object-valued field, such as a map of text per locale, no longer accepts `{ copy: {} }`. The submission schema is unchanged: an empty object is a value its field's value schema checks, and only `''` and `null` skip the value schema of an optional field.

- [#630](https://github.com/schema-engine/schema-engine/pull/630) [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00) Thanks [@andeeplus](https://github.com/andeeplus)! - Export `fitsMask(value, { mask, definitions, unmask })` from `@schema-engine/forms/default-elements`, beside `maskedInputConfigCheck`: the check the `masked-input` value declaration makes, for a widget of your own that masks the value. `fitsMask('12-3', { mask: '00-00' })` is `false`.

- [#505](https://github.com/schema-engine/schema-engine/pull/505) [`9e5822b`](https://github.com/schema-engine/schema-engine/commit/9e5822b0a4aa6f2e04d7f135b6fd7cfe7b9ac604) Thanks [@andeeplus](https://github.com/andeeplus)! - Add `focus(path, { source })`, `getFocusedPath()` and `subscribeFieldEvents(listener)` to the form state container, so a renderer can tell a runtime which field the user is in and when a field's value was committed.

    A renderer reports `focus` once when the user enters a field (`source: 'program'` when the form moved focus itself) and `blur` once when they leave it; a `focus` of another path ends the visit before it exactly as `blur` does. `blur` compares the value with the one at focus, the way `dirty` compares with the defaults, and `subscribeFieldEvents` publishes `{ type: 'focus', path, source }` and, when the value changed, `{ type: 'commit', path, value, previous, source }`. A `setValue` outside a visit, a reset, a row command, `sync` or hydration is never one. The events are not part of the snapshot, and a `focus` or `blur` issued from a listener runs once the command that notified it is done, and until then follows its row as the open visit does (a row operation moves it, a removed row or a reset drops it). `getFocusedPath()` is where the open visit is now (it moves with its row, and is none once a reset or a row operation ends it), for a host that mirrors the visit. `FormFieldEvent` and `FormFieldSource` are exported from `@schema-engine/forms/state-container`, and the conformance suite checks the new commands.

    Breaking for a container of your own that implements `FormStateContainer`: implement the three new members. `createFormStateContainer` and the renderers need no change.

    Before:

    ```ts
    container.setValue('email', value);
    container.blur('email');
    ```

    After, for a host that reports focus:

    ```ts
    container.focus('email', { source: 'user' });
    container.setValue('email', value);
    container.blur('email');
    ```

- [#534](https://github.com/schema-engine/schema-engine/pull/534) [`9c4402f`](https://github.com/schema-engine/schema-engine/commit/9c4402f7896a87047eec11785b37d3f9f76c2e82) Thanks [@andeeplus](https://github.com/andeeplus)! - `field_focus`, `field_commit` and `form_change` take `fields`: dotted paths keyed like errors and touched, with `*` for a row index (`contacts.*.email`). A path matches when it and the pattern agree over the shorter of the two: `contacts` covers every field of every row, and `contacts.*.email` matches `contacts.2.email` and also `contacts` and `contacts.2`, which hold that field, so a row added or a composite committed whole reaches the entry. `form_change` matches by its `changed` paths. `field_commit` takes `validity`: `'any'` (the default), `'valid'` or `'invalid'`, which run the entry only when the committed value passes (or fails) the field's rules, after a rule still pending at the commit has settled; a newer commit of the same field supersedes the wait. A commit that could not be checked (its rules threw, or the field held another value by then) has `field.valid` `false` and runs no entry whose `validity` is `'valid'` or `'invalid'`.

    The runtime applies `fields` through the dispatcher's `accept` predicate, before any timer, so an edit outside `fields` neither resets a `debounce` nor replaces the run of a matching edit, and `validity` after the check. A commit ends the debounced run of the value it replaced as it arrives (`accept` answering `'supersede'`), before its own check is settled, so a commit that is not valid, or still being checked, never leaves the earlier value to be saved.

    Before, the entry ran for every change of every field, and the action compared `context.formData` with the values it saw last to find out whether `email` changed:

    ```ts
    // { $type: 'save', triggers: ['form_change'] }
    ```

    After:

    ```ts
    // { $type: 'save', triggers: [{ trigger: 'form_change', fields: ['email'], debounce: 300 }] }
    // { $type: 'save', triggers: [{ trigger: 'field_commit', fields: ['contacts.*.email'], validity: 'valid' }] }
    ```

- [#534](https://github.com/schema-engine/schema-engine/pull/534) [`9c4402f`](https://github.com/schema-engine/schema-engine/commit/9c4402f7896a87047eec11785b37d3f9f76c2e82) Thanks [@andeeplus](https://github.com/andeeplus)! - Add the form triggers `field_focus` and `field_commit`, fired by the forms runtime for the whole form from the container's field events and never attached to an element. The action context carries `field: { path, value, previous, valid, source }` (typed `FormActionField`, which `@schema-engine/forms` exports): `previous` is the value when the user arrived, `source` is `'user'` or `'program'` (focus the form moved itself), and `valid` is whether the committed value passes the field's rules, known once a rule still pending at the commit has settled (`undefined` on `field_focus`). The check runs the field's rules once more for the commit, silently: an asynchronous rule is called again and a debounced rule's delay applies before `field_commit` runs, whether or not the action reads `valid`; an entry whose `fields` do not name the field costs nothing. Both take `debounce`, and the lane of their runs is the field path, so fields never wait on each other. `FormActionTriggerSchema` and the JSON Schema export list both. `field_commit` fires only for a visit that changed the value: a write with no visit (`setValue` from code, a reset, a row command, hydration) is never a commit, and a renderer that does not report focus to the container fires neither trigger. A field trigger answers for the actions of the step that was current when the visit began, so a field that Next unmounts commits to its own step and a path that two steps hold answers with the step the user was in.

    ```ts
    // { $type: 'save_field', triggers: [{ trigger: 'field_commit', debounce: 300 }] }
    // runs 300 ms after the user leaves a field they changed, and reads context.field
    ```

    Before, an entry could only react to a field through `form_change`, which carries no field and fires per keystroke:

    ```ts
    // { $type: 'save_field', triggers: ['form_change'] }
    ```

- [#525](https://github.com/schema-engine/schema-engine/pull/525) [`f4e302d`](https://github.com/schema-engine/schema-engine/commit/f4e302d11103f067b14a2278215d255f6c490bf5) Thanks [@andeeplus](https://github.com/andeeplus)! - A reset fires its own trigger, `form_reset`, once, and is no longer reported as `form_change`. `form_change` now means the values changed by something other than a reset: a field the user edited, a row command, code. The runtime fires `form_reset` from the one place that sees every reset (`container.reset()`, the `reset` action, `useFormContext().reset`, a native reset), with the first step's actions, and drops a pending debounced `form_change`. The `onChange` callback of a renderer and of `createFormRuntime` still fires for a reset that changed the values, since it reports that the values changed.

    This fixes the documented auto-save plus reset recipe: `reset` on `form_submit_success` removes the draft and resets the form, and the reset's own `form_change` made `auto_save` write the defaults back under the same key.

    The `form_change` context carries `changed`, the dotted paths whose value changed in that update (`['contacts.1.email']`), and an array is listed itself (`contacts`) when its row count changes; a move that keeps the row count lists the paths inside the rows whose values changed. An object is listed itself only when it is added or removed as a whole (`address`, when `address` was absent); a key added to or removed from an object that exists before and after is listed as its own path (`address.line2`). With `debounce`, `changed` lists the paths of every update of the wait, once each, and of every earlier run that the run replaced before it finished. The runtime compares the container's values itself, so a container of your own needs nothing more than `subscribe(listener: () => void)`.

    Breaking: an entry on `form_change` no longer runs for a reset. List `form_reset` too to answer both.

    Before:

    ```ts
    // { $type: 'record', triggers: ['form_change'] } also ran when the form was reset,
    // and could not tell which field changed
    ```

    After:

    ```ts
    // { $type: 'record', triggers: ['form_change'] } runs for an edit and reads context.changed
    // { $type: 'record', triggers: ['form_reset'] } runs once for a reset
    // list both triggers to answer both: triggers: ['form_change', 'form_reset']
    ```

- [#604](https://github.com/schema-engine/schema-engine/pull/604) [`075f877`](https://github.com/schema-engine/schema-engine/commit/075f8772284b54e9f8f25b2f34c5738859c7dcdc) Thanks [@andeeplus](https://github.com/andeeplus)! - - The header slot (`StepHeaderConfigSchema`) takes `showTitle`, default `true`, and the exported JSON Schema lists it. With `view.header.showTitle: false` the title stays in the page as the heading, visually hidden, so a screen reader still names the form or step by it; the description and the step counter are unchanged.
    - When the hidden title is all a header shows (no description, no counter), the whole header is visually hidden and the shell leaves no empty band: the card's header section, the hero's header margin and the gap of a stack, sidebar or split screen drop out.
    - Forms Radiant hides it with its `se-visually-hidden` class. The shadcn registry's `step-header` hides it with Tailwind's `sr-only`, and its `card-shell.css` and `hero-shell.css` collapse the header wrapper; copy `step-header` and the recipe styles again (`shadcn add`) to pick up `showTitle`.

- [#598](https://github.com/schema-engine/schema-engine/pull/598) [`f5f7019`](https://github.com/schema-engine/schema-engine/commit/f5f70191eb66ed392d0190751081fa915886d50e) Thanks [@andeeplus](https://github.com/andeeplus)! - The objects an element config holds refuse a key they do not declare, as the element itself does since `BaseFieldSchema` became strict: a choice option (`ChoiceOptionSchema`) and a constraint report it as `forms/unknown-element-key` (`{ type, key }`) at that key, and so does the element's `grid`, which reported Zod's `unrecognized_keys` before. A step's constraints share the constraint schema and refuse an unknown key with Zod's `unrecognized_keys`. The exported JSON Schema of an option and a constraint says `additionalProperties: false`.

    Breaking: a config with such a key no longer validates; remove or rename the key. Before, `{ "value": "a", "label": "A", "lable": "A" }` in `options` and `{ "field": "plan", "operator": "in", "value": ["pro"], "values": ["team"], "$type": "show" }` in `constraints` parsed, and the extra key was dropped. After, `validateForm` refuses each at `options.0.lable` and `constraints.0.values`.

    Forms Radiant honours `readOnly` on its text controls and slider: the text controls of `input`, `textarea`, `number`, `masked-input` and `input-otp` are read-only (a read-only code also ignores a paste), and a `slider` ignores changes while its thumbs stay focusable (`aria-readonly`), where before the key did nothing. Its other controls honour it too: see the read-only changeset of `forms-react` and `forms-radiant`. Breaking: its `se-input-otp` host names the characters a slot takes `allowedCharacters`, as the element config does, in place of `pattern`, so markup that set `pattern` on it sets `allowedCharacters`.

    The shadcn registry's `input-otp` block reads `allowedCharacters`, as its README documents: `numeric` (the default) takes digits only and asks for a numeric keyboard, `alphanumeric` takes letters and digits. Before, it took any character whatever the config said; copy the block again to get the fix.

- [#525](https://github.com/schema-engine/schema-engine/pull/525) [`ad78c79`](https://github.com/schema-engine/schema-engine/commit/ad78c79774f10a476074b15ec6979cb26eb92a8b) Thanks [@andeeplus](https://github.com/andeeplus)! - The runtime fires `form_submit_invalid` and `step_invalid` when validation refuses a submit or a move forward, with the failing paths in `context.invalid`. Before, a refused submit or Next ran no action at all (`form_submit_start` comes only after validation passed), and Radiant alone derived a DOM event, `se-action-submit-invalid`, that React did not have.

    `form_submit_invalid` fires once per submit that ends before `form_submit_start`: validation found errors (`invalid` lists their paths), validation could not run (`invalid` is empty), or the values do not match what the form declares (`invalid` lists the mismatching paths). `step_invalid` fires for a Next, a jump or a submit on an earlier step that validation refused, with the failing paths of the step (empty when validation could not run). Neither is awaited, so a slow action does not hold the form's lock, and neither fires for a check an edit outran. Radiant's `se-action-submit-invalid` is kept and fires on exactly the outcomes that fire `form_submit_invalid`.

    Before:

    ```ts
    // no action ran when a submit or Next was refused; React had no signal
    ```

    After:

    ```ts
    { id: 'track', $type: 'gtm_event', eventName: 'form_invalid', triggers: ['form_submit_invalid', 'step_invalid'] }
    // the action reads context.invalid, such as ['email']
    ```

- [#607](https://github.com/schema-engine/schema-engine/pull/607) [`ae402f8`](https://github.com/schema-engine/schema-engine/commit/ae402f83155864fcd237a6b809252f35bd0d2e53) Thanks [@andeeplus](https://github.com/andeeplus)! - A new config no longer clears what the user typed. When `FormRenderer` (React or Radiant) receives a new config or engine while the form is in use, as in a live editor or builder, the new form keeps each value the user changed wherever the new config still has a field at the same path with the same `$type`. A list keeps its rows, and their ids, by the same rule. A removed field is dropped. A new field, a field whose `$type` changed and a field the user never changed start from their defaults, so an edited `defaultValue` shows. A kept value the new field cannot hold, such as a select option that is gone, starts from its default too; a value only the new rules refuse is kept, and validation reports it. Dirty is measured against the new defaults, touched marks and errors start empty, and a wizard stays on its current step when the new config still has a step with its id. When the values changed, `onChange` and one `form_change` action, with the changed paths in `changed`, report it.

    Breaking: a new config no longer starts a fresh form. To start one for each config, as before, give the form a new identity: a `key` on `FormRenderer` in React (`<FormRenderer key={config.id} ... />`), a new `se-form-renderer` element in Radiant.

    `createFormRuntime` takes `previous`, the runtime the new one replaces, which is how both renderers do it. In Radiant, new `defaultValues` still start a fresh form.

- [#551](https://github.com/schema-engine/schema-engine/pull/551) [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3) Thanks [@andeeplus](https://github.com/andeeplus)! - A list's `minItems` and `maxItems` attributes are now checked, on `arrayElements` and on any container with `containerKind: 'array'`. Before, only explicit `minItems` and `maxItems` rules were checked, so a form whose list was below `minItems` submitted. Now validation reports `minItems` or `maxItems` at the list, and `engine.submissionSchema` rejects such a list, with `minItems` and `maxItems` in its JSON Schema. The attribute is the hard bound, which no rule loosens. A blocking rule of the same `$type` that is equal or tighter stands in for it, with its own `message` and `id`, so the list reports one issue. A looser one cannot relax it: the attribute still blocks, and the console warns once, naming the list. A `warning` rule adds a warning while the attribute still blocks. The submission schema holds the list to the same bound. A `maxItems` rule now passes a list that has no value.

    A list with no value now has no row fields, as an empty list already had none. Before, a required field inside the rows of such a list reported `required` at a path like `people.who`, which no control renders, so the form could not submit and showed nothing. Now nothing is reported inside it. To ask for at least one row, set `minItems: 1`, which reports at the list.

- [#618](https://github.com/schema-engine/schema-engine/pull/618) [`0945dd1`](https://github.com/schema-engine/schema-engine/commit/0945dd17ceb7b54cbb4f5b9429d8ac813b5c2346) Thanks [@andeeplus](https://github.com/andeeplus)! - The `masked-input` value declaration refuses a value that does not fill its mask (a slot left empty, a character that does not fit its slot, a separator out of place), with `params: { mask }`. A half-filled masked input is now an error on its field, and `submissionSchema` refuses the value on a server. Breaking: `maskedInputFieldValue(config)` needs the element's config, with its `mask` (and `definitions` and `unmask` when it sets them), where the argument was optional.

- [#546](https://github.com/schema-engine/schema-engine/pull/546) [`cbfb83a`](https://github.com/schema-engine/schema-engine/commit/cbfb83ab425d38602d150f95eff91a98b1f9bb33) Thanks [@andeeplus](https://github.com/andeeplus)! - The `auto_save` entry no longer takes `storageKey`, and a `reset` removes the draft at the key that `auto_save` writes.

    A form has one draft: at `autosave_<formId>`, or at the key of `getStorageKey(formId)`. The per-entry `storageKey` wrote a draft that the `reset` never removed, so the next visit restored values the user had already submitted. The option is gone from the config schema and the JSON Schema export, and a leftover `storageKey` on an entry is ignored when the entry is parsed: later saves go to the form's key, which the `reset` clears. Only future writes change key: a draft already stored under a former per-entry `storageKey` stays there until the app removes or migrates it, for example once with `storage.remove('contact-draft')`.

    `getStorageKey` now takes the form id, not the action context, and `formResetPlugin` takes it too: its default `clearDraft` removes the draft at that key, in the same per-key order as a save: a save still writing, or still waiting for `shouldSave`, finishes first, and one the reset aborted before it wrote writes nothing, so a storage that ignores the `AbortSignal` of its `save` cannot write the draft back either. `createBrowserActionRegistrations({ getStorageKey })` passes one function to both plugins, so they cannot disagree. `clearDraft` still replaces the removal as a whole. `getAutoSaveDraftStorageKey(formId)` is exported, so code that reads the draft itself, such as a restore on `form_mount`, uses the default key without spelling it.

    Breaking: drop `storageKey` from `auto_save` entries, and give both plugins a `getStorageKey` that takes the form id.

    Before:

    ```ts
    // { "$type": "auto_save", "storageKey": "contact-draft" } wrote contact-draft, and a reset left it in storage
    autoSavePlugin({ storage, getStorageKey: (context) => `form:${context.formId}` });
    formResetPlugin({ storage });
    ```

    After:

    ```ts
    // { "$type": "auto_save" } writes the form's draft; a reset removes it
    const getStorageKey = (formId: string) => `form:${formId}`;
    autoSavePlugin({ storage, getStorageKey });
    formResetPlugin({ storage, getStorageKey });
    // or createBrowserActionRegistrations({ getStorageKey }) for both
    ```

- [#596](https://github.com/schema-engine/schema-engine/pull/596) [`088b5b2`](https://github.com/schema-engine/schema-engine/commit/088b5b29ca8c28295b4c5dbfdc1a3c6b55869e69) Thanks [@andeeplus](https://github.com/andeeplus)! - A recipe takes any number of steps, and the `wizard` recipe takes a `shell`. Behavior change: `validateForm` used to refuse a single-step recipe (`card`, `split-screen`, `hero-background`) on a form of several steps and a wizard recipe on a form of one step; both configs now validate. A form with no step is still `forms/no-steps`, with or without a `view`.

    A recipe's kind now says how the steps are shown, not how many there are:

    - A wizard recipe shows one step at a time, even a single one: the step header, progress at 1 of 1 and the submit button.
    - A single-step recipe shows every step on one page inside its shell. Its header names the form (its `title` and `description`, no step counter) when more than one step is shown, and one press of the submit button validates and submits every step: the runtime submits from any step, every trigger runs the form's actions and those of every active step, and an invalid submission focuses the fields in error on every step without moving.

    So a form builder can switch `view.$type` between `card` and `wizard`, and add or remove steps, without rewriting `view` or `steps`.

    ```ts
    engine.validateForm({
    	id: 'signup',
    	view: { $type: 'card', shell: { appearance: { surface: 'flat' } } },
    	steps: [contact, address], // shown together, submitted together
    });
    engine.validateForm({
    	id: 'signup',
    	view: { $type: 'wizard', shell: { appearance: { surface: 'flat' } } }, // keeps the card's shell
    	steps: [contact], // progress at 1 of 1
    });
    ```

    The `wizard` recipe declares a `shell` slot that takes the card's `appearance` (`size` and `surface`). Its stack shell stays frameless until the `shell` picks a `surface`, which frames it with the card's border, shadow and background, in both renderers and the shadcn registry's `stack-shell`.

    For renderer authors: `getRenderableSteps(config, currentStep, recipe)` takes the recipe the `view` selects (only the current step for a wizard recipe, every step otherwise), the new `stepHeaderContent` from `@schema-engine/forms/recipes/built-in` is what a step header shows, `FormRuntimeConfig` takes the form's `view`, and a Forms Radiant slot factory receives the recipe's `kind`. The shadcn registry's `step-header` and `stack-shell` changed; copy them again.

    Breaking for renderer authors: `getRenderableSteps` needs its third argument, or it paints every step; pass `getViewRecipe(engine, config)`. A recipe bound to `wizardSpec` with `defineRecipe` or `defineFormRecipe` now covers its `shell` slot.

- [#514](https://github.com/schema-engine/schema-engine/pull/514) [`a8ea338`](https://github.com/schema-engine/schema-engine/commit/a8ea338904a5e6d8914c645eb1542b989caa91e0) Thanks [@andeeplus](https://github.com/andeeplus)! - The `required` rule counts text of only whitespace and invisible characters as empty, so `'   '` and a zero-width space (`'\u200B'`) no longer pass a required field. The invisible characters are Unicode's default-ignorable code points: zero-width spaces and joiners, the word joiner, the byte order mark, the soft hyphen, bidi controls, variation selectors and Hangul fillers. There is no option to turn this off; an application that needs the old check can register its own `required` rule, since the last registration of a `$type` wins.

    `minLength` and `maxLength` take an optional `trim` that counts the text without the whitespace and invisible characters at either end. It keeps those inside the text, such as the joiner in an emoji sequence, and the variation selectors and emoji tags that end the last visible character (`❤️`). It is off by default, since spaces matter in a password. No rule changes the submitted value.

    ```ts
    const bio = {
    	$type: 'textarea',
    	name: 'bio',
    	rules: [{ $type: 'required' }, { $type: 'minLength', value: 10, trim: true }],
    };
    ```

- [#551](https://github.com/schema-engine/schema-engine/pull/551) [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3) Thanks [@andeeplus](https://github.com/andeeplus)! - `required` on a checkbox or a switch now means ticked, as on a native required checkbox. Before, a required `checkbox` or `switch` left unticked (`false`) passed, so a required consent box could be submitted unticked. Now the field reports `required` and the form does not submit until it is ticked, and the submission schema refuses `false` for it as well where its key is required (`not: { const: false }` in its JSON Schema).

    Whether `false` is an answer is the element's to say, not the value type's: a registration whose `false` means unchecked sets `falseIsUnanswered: true` beside `value`, as the `checkbox` and `switch` contracts do. On any other element `false` is an answer, so a yes or no input of your own with boolean values still answers a required question with `false`. A rule's handler reads it as `context.falseIsUnanswered` (`createValidationContext({ falseIsUnanswered })` sets it on a scope you build). `false` is still a value for the `is_empty` and `is_not_empty` constraint operators and for `relate`.

- [#525](https://github.com/schema-engine/schema-engine/pull/525) [`a6ad9c5`](https://github.com/schema-engine/schema-engine/commit/a6ad9c51686c045e9f6c31978c7e16c3d11e4461) Thanks [@andeeplus](https://github.com/andeeplus)! - The `reset` action no longer lists `resetToDefaults`, and a `confirmMessage` that nothing can show is refused when the form is parsed.

    `resetToDefaults` was accepted and ignored: `false` behaved like `true`, because the container has one reset, back to its defaults. The option is gone, and so is the second argument of `formResetPlugin`'s `resetForm`. A leftover `resetToDefaults` on an entry is dropped when the entry is parsed.

    `formResetPlugin` defaulted `confirm` to `() => false`, so an entry with a `confirmMessage` was cancelled as "Reset cancelled by user" although no user was asked. Without a `confirm`, the registration's schema now refuses `confirmMessage`: parsing reports an issue at `confirmMessage`, and the JSON Schema export lists the key as forbidden. `createBrowserActionRegistrations` still passes `window.confirm`.

    A config whose `confirm` is only known at run time (`confirm: options.confirm`, a function or `undefined`) is accepted too and returns a registration of either schema; a config that names `confirm` as a function or leaves it out keeps its one schema.

    Breaking: drop `resetToDefaults` and the second argument of `resetForm`, and give `formResetPlugin` a `confirm` wherever an entry sets `confirmMessage`.

    Before:

    ```ts
    formResetPlugin({ storage, resetForm: (context, resetToDefaults) => context.form.reset() });
    // { $type: 'reset', confirmMessage: 'Clear the form?' } parsed, and every run was cancelled
    ```

    After:

    ```ts
    formResetPlugin({
    	storage,
    	confirm: (message) => window.confirm(message),
    	resetForm: (context) => context.form.reset(),
    });
    // { $type: 'reset', confirmMessage: 'Clear the form?' } needs the confirm above; without it, parsing reports an issue at confirmMessage
    ```

- [#570](https://github.com/schema-engine/schema-engine/pull/570) [`7cfd1a7`](https://github.com/schema-engine/schema-engine/commit/7cfd1a7dc2590c4982e733e0c81bcf87f4a187ff) Thanks [@andeeplus](https://github.com/andeeplus)! - Show the server's message on a failed submission. A Problem Details `detail` (rate limited, form closed, consent required) never reached the `submission-alert`.

    - An `onSubmit` that rejects after `setServerErrors` gave the form itself (`FORM_ROOT`) an issue now fails with those issues as `snapshot.submission.failures`, each with its own `type`, `params` and `message`, instead of `callbackFailed`. A rejection with no answer about the form is still `callbackFailed`.
    - The `submit` action's failure is the server's `error`, `message` or `detail` even when the action sets `errorMessage`, which now only replaces a failure the server gave no text for (a bare status, a network error).
    - The Forms Radiant `submission-alert` shows the text of each failure of the submission, a failed validation's included, through the form's `formatIssue` and else the failure's `message`, as the React registry alert does. Its `errorMessage`, else its default, shows only where there is no such text.

    The library still words nothing: a formatter picks a text by the failure's `type`, the problem's `type` from `fromProblemDetails`.

    Breaking: a program that read `failures[0].type === 'callbackFailed'` after `setServerErrors({ [FORM_ROOT]: ... })` and a rejection reads the server's `type` (`'server'` when it gave none). A Forms Radiant alert shows a rejection's own message (`new Error('Payment declined')`), and the formatter's text of a failed validation, where it showed `errorMessage`; a `submit` action with `errorMessage` shows the server's message where the response has one.

    Before, `onSubmit` sets `fromProblemDetails({ type: 'https://example.com/problems/closed', detail: 'This form is closed' })` and throws `new Error('HTTP 410')`:

    ```ts
    snapshot.submission.failures;
    // [{ type: 'callbackFailed', source: 'submission', message: 'HTTP 410' }]
    // Radiant alert: "An error occurred during submission" (or its errorMessage)
    ```

    After:

    ```ts
    snapshot.submission.failures;
    // [{ type: 'https://example.com/problems/closed', source: 'submission', message: 'This form is closed' }]
    // Radiant and React alerts: "This form is closed"
    ```

- [#554](https://github.com/schema-engine/schema-engine/pull/554) [`84464fe`](https://github.com/schema-engine/schema-engine/commit/84464feac6da66a2cd016a1d1576eb08666c7aef) Thanks [@andeeplus](https://github.com/andeeplus)! - Config defaults that reach one field now resolve by one rule at every level, and the config is never refused for it: the outer default wins. The application's `defaultValues` beat every config default, as before. A container's default beats a field's own `defaultValue` for what it gives: a group's record `defaultValue`, a list's own `defaultValue` rows, the rows an outer default gives a list, and a list's `initialValues`, the record a new row starts from. The field's own `defaultValue` fills only what the container leaves out, in seeded and added rows alike, and gives no warning. Of two defaults at the same level, such as one name with a default in two steps, the first in document order is used, key by key, where the last used to win. A warning names each such field and the config key of both defaults (`'plan': steps.0.elements.0.defaultValue over steps.1.elements.0.defaultValue`).

    `checkStartValues(engine, config, defaults)` is new: it returns `{ values, dropped, conflicts }`, the values a form starts with, each default dropped (its `path`, `origin`, `reason` and `message`) and each conflict (the field and the config keys `kept` and `dropped`), and logs nothing. `collectStartValues` is its `values`, with the warnings written from it.

    A default the field refuses is now dropped at the deepest path the check knows, never above it. A refused cell of a row goes alone and the rest of the row stays, where the whole list used to be dropped; a refused row of a list of values keeps its place with `''`, the value a new row holds with no default, so the other rows keep their indexes and row ids. The submission schema's partial reports each issue at that path (`tags.1`, not `tags`), and so does the agent tool.

    A refused default is not a value: the path starts from the next default in rank, so a group `defaultValue` its field refuses (`'x'`) leaves its fields' own defaults in place, and the second of two defaults at one level applies when the first is refused. The warning names a refused config default once at its template path (`items.a`), not once per seeded row.

    Breaking: a form that relied on a field's own `defaultValue` beating its container's, or on the last of two defaults at one level winning, now starts from the other value. Remove the key from the container's default (or its `initialValues`), or keep only the default you want.

    Other results this changes:

    - A group's `defaultValue` beats the `defaultValue` of a field inside it (`billing.plan`) for the keys it gives, where the field's own used to win; the field's own still fills the keys the group leaves out.
    - A field with a dotted name (`billing.plan`) declared after a group whose `defaultValue` gives that key starts from the group's value, where it used to override it.
    - The `defaultValue` of an outer group beats the `defaultValue` of a group inside it, key by key, and the inner one fills the keys it leaves out, where the inner one used to replace the outer's whole.
    - A list's `defaultValue` rows keep the values they give, where a child's `defaultValue` used to replace them in every row; the child defaults fill the keys a row leaves out.
    - In a row, a group's `defaultValue` no longer drops the defaults of the fields inside it: they fill the keys it leaves out, as outside a list.
    - A row child with a dotted name (`a.b`) nests its value (`{ a: { b } }`), as its field path does, where a new row used to hold the flat key `'a.b'`.

- [#571](https://github.com/schema-engine/schema-engine/pull/571) [`541bab4`](https://github.com/schema-engine/schema-engine/commit/541bab46a3f0e093f6fb32b506365c305bb34497) Thanks [@andeeplus](https://github.com/andeeplus)! - Time the current step from when the runtime entered it, and add `metadata.stepTime` to the action context. `metadata.stepStartTime` was set when an action first read the context on a step, so a step no action watched reported the read time, or the form's start, instead of when the step began. The runtime now records the start when the current step changes, a reset back to the first step included. `metadata.stepTime` is the milliseconds since then, and the `submit` action sends it as `__metadata.stepTime`. The `gtm_event` action, which spreads the metadata into its data-layer event, carries `stepTime` and the corrected `stepStartTime` too.

    `stepTime` is optional in `BuilderActionBaseContext['metadata']`, so a context built by hand (a test of an action) need not set it; the runtime always sets it, and a reader without it can use `Date.now() - stepStartTime`.

    Before, with Next pressed at 4 s and the form submitted at 9 s, with no action run before the submit:

    ```
    __metadata.stepStartTime=<form start>
    __metadata.totalFormTime=9000
    ```

    After:

    ```
    __metadata.stepStartTime=<form start + 4000>
    __metadata.stepTime=5000
    __metadata.totalFormTime=9000
    ```

- [#594](https://github.com/schema-engine/schema-engine/pull/594) [`a2cb14c`](https://github.com/schema-engine/schema-engine/commit/a2cb14c3de1a73dfc9ecbc155d74e2692c5e2d22) Thanks [@andeeplus](https://github.com/andeeplus)! - An element config refuses a key its schema does not declare. `BaseFieldSchema` is now a strict object, and `z.extend` keeps it strict, so every default element, the `date` and `date-range` registry elements and every custom element built on `BaseFieldSchema` refuse an unknown key with the config issue `forms/unknown-element-key` (`{ type, key }`) at the key. Before, the key was dropped and did nothing, so a misspelled or wrong-cased key, such as React's `readOnly` where the schema read `readonly`, failed silently. A custom element that wants an open config spreads the shape instead: `z.looseObject({ ...BaseFieldSchema.shape, ... })`. A schema of another library keeps the strictness its author gave it. The exported JSON Schema of each element says `additionalProperties: false`.

    Breaking: element keys follow the DOM and React property names. Rename or remove these keys:

    | Element        | Before                                                               | After                                                               |
    | -------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
    | every field    | `readonly`                                                           | `readOnly`                                                          |
    | `input-otp`    | `pattern: 'numeric' \| 'alphanumeric'`                               | `allowedCharacters` (in the DOM, `pattern` is a regular expression) |
    | `checkbox`     | `checked`, `form`                                                    | removed: no renderer read them; the start value is `defaultValue`   |
    | `switch`       | `size: 'sm' \| 'md' \| 'lg'`                                         | removed: no renderer read it; use the `size` appearance axis        |
    | `masked-input` | `lazy`, `overwrite`, `placeholderChar` (ignored since their removal) | refused                                                             |

    Before:

    ```json
    { "$type": "textarea", "name": "notes", "readonly": true, "lable": "Notes" }
    ```

    `readonly` made the field read-only in Forms React, `lable` was dropped so the field had no label, and `validateForm` reported nothing; an author who wrote React's `readOnly` got an editable field. After, `validateForm` refuses `readonly` and `lable` with `forms/unknown-element-key`; write `{ "$type": "textarea", "name": "notes", "readOnly": true, "label": "Notes" }`.

    Forms React reads `readOnly` from the config for the `readOnly` of `fieldProps` (what every control does with it is in the read-only changeset of `forms-react` and `forms-radiant`); `useFormField`'s config type takes `readOnly` in place of `readonly`. Forms Radiant reads `allowedCharacters` for `input-otp`.

- [#579](https://github.com/schema-engine/schema-engine/pull/579) [`9190f08`](https://github.com/schema-engine/schema-engine/commit/9190f0836360e5252864d9c0ec0b91494f92d9f9) Thanks [@andeeplus](https://github.com/andeeplus)! - Add a strict submission to the form state container, for a server that must refuse what a browser posted rather than drop it. `submit({ strict: true })` answers `{ outcome: 'invalid', refused }` with one `{ path, reason }` (`FormValueRefusal`) for each key a passed submission would leave out or replace, nested paths included: a key no field that holds a value declares (`'undeclared'`, a static element's name too), a value at a path that takes no part (`'excluded'`: a hidden or disabled field, a row field a constraint hides, a field of a skipped step) and a top-level key the config's `payload` replaces (`'payload'`). `submit({ values })` submits a whole tree, written as `setValues` writes it in the same update, so its keys with a reserved segment are refused too (`'reserved-segment'`), inside the value of a field that holds a record as well (`copy.constructor` for `{ copy: { en: 'x', constructor: 'y' } }`). A plain `submit()` is unchanged.

    Breaking for a container of your own that implements `FormStateContainer`: `submit` takes the `FormSubmitOptions`, and an `'invalid'` result may carry `refused`. The conformance suite checks both.

    Before:

    ```ts
    // payload: { tenant: 'from-payload' }
    const body = { a: 'x', zzz: 'undeclared', tenant: 'spoofed' };
    container.setValues(body);
    await container.submit(); // { outcome: 'passed', values: { a: 'x', tenant: 'from-payload' } }
    ```

    After:

    ```ts
    await container.submit({ strict: true, values: body });
    // { outcome: 'invalid', refused: [{ path: 'zzz', reason: 'undeclared' }, { path: 'tenant', reason: 'payload' }] }
    ```

- [#583](https://github.com/schema-engine/schema-engine/pull/583) [`50dd60f`](https://github.com/schema-engine/schema-engine/commit/50dd60f7f52b27b03b3ad0be287aa42b82767e0f) Thanks [@andeeplus](https://github.com/andeeplus)! - Add a strict form validation for a server that publishes authored forms. `engine.validateForm(json, { strict: true })` and `engine.safeValidateForm(json, { strict: true })` refuse a constraint whose `field` resolves to no field the form declares, as an issue at the constraint's `field`, instead of the console warning a plain validation logs once per form. A form the engine already normalized is checked too, with its sources resolved as in its JSON. The option types are exported as `ValidateFormStrictOption` and `ValidateFormValuesOption`. Without `strict` nothing changes: a host may still render that field itself (React's `useFormField`).

    ```ts
    const result = engine.safeValidateForm(json, { strict: true });
    // { success: false, issues: [{ path: ['steps', 0, 'elements', 1, 'constraints', 0, 'field'], message: "Constraint 'equals' reads 'plans', ..." }] }
    ```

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

    The metadata the action adds follows the same rule: `__metadata.totalFormTime` and the rest, not one JSON entry.

    A 2xx answer is now a success whatever its body. The action read every success as JSON, so a 204 or a text answer failed the submission. `onSuccess` and the result's `data` get the parsed body when its content type is JSON, its text otherwise, and `undefined` when there is none.

    A failed submission also reads `application/problem+json` and any other `+json` error body: its message is the body's `error`, `message` or `detail` (the RFC 9457 explanation, as `fromProblemDetails` reads it), else the HTTP status. Only `application/json` was read before.

    Forms Radiant's native post now sends a `Date` value as its ISO text; it sent nothing for one before.

- [#503](https://github.com/schema-engine/schema-engine/pull/503) [`238fc58`](https://github.com/schema-engine/schema-engine/commit/238fc58b637e9e535bf8c9c3f90f3def12865f45) Thanks [@andeeplus](https://github.com/andeeplus)! - A form action's `triggers` take items: a trigger name, or an object `{ trigger, ...options }` for a trigger that takes options. An option a trigger does not take is a validation issue at that option (`['actions', 0, 'triggers', 1, 'debounce']` for `debounce` on `form_submit`). The JSON Schema export of an action lists each `triggers` item as a trigger name or an object with that trigger's options, written from the same definition `validateForm` checks. An action whose schema exports itself (any library with Standard JSON Schema) gets the same `id`, `$type`, `enabled` and `triggers` keys, so a closed schema for its own arguments no longer rejects them. The root of such a schema must be an object (`type: 'object'` or `properties`, with no `$ref`, `anyOf`, `oneOf`, `allOf`, `not` or `if` at the root and no `$id` of its own, and no keyword the entry does not carry over: `minProperties`, `maxProperties`, `propertyNames`, `unevaluatedProperties`, `dependentRequired`, `dependentSchemas` and `dependencies` would be dropped from the entry, which would then accept what parsing rejects). It moves, as it is, to the definition `action-arguments`, and the entry holds the envelope keys with a reference to each property of the moved copy, so a closed object stays closed and a recursive schema (`next: { $ref: '#' }`) keeps its nested levels free of the envelope. Any other root (a root `$ref`, a union, a combinator, a type that is not `object`, an `$id` of its own, a keyword of the root the entry cannot carry) is refused at export with a `RegistryError` with code `'action-arguments-not-an-object'`, naming the action and what its root is: make the root of the action's schema an object. Parsing and dispatching the action are unaffected, only the JSON Schema export refuses.

    Breaking: the parsed `triggers` of an action config hold items, so code that read them as names changes, and an action whose schema's root is not an object no longer exports to JSON Schema. `FormActionConfig` is now the parsed shape; an action an author writes, with trigger names, is the new `FormActionInput`, which `FormConfig` and `FormStep` take. Authoring an action with names in a form config is unchanged.

    Before:

    ```ts
    const send: FormActionConfig = { id: 'send', $type: 'submit', triggers: ['form_submit'] };
    action.triggers?.includes('form_submit');
    ```

    After:

    ```ts
    const send: FormActionInput = { id: 'send', $type: 'submit', triggers: ['form_submit'] };
    action.triggers?.some((item) => item.trigger === 'form_submit');
    ```

- [#584](https://github.com/schema-engine/schema-engine/pull/584) [`cbe6f84`](https://github.com/schema-engine/schema-engine/commit/cbe6f840417653ad2a3ac42652a0ab64f2fb2756) Thanks [@andeeplus](https://github.com/andeeplus)! - `validateForm` refuses a duplicate element id (code `forms/duplicate-element-id`) and a duplicate rule id (code `forms/duplicate-rule-id`), each with `{ id }` as `params` and the issue at the second occurrence. Element ids are unique across the whole form (every step, inside groups and rows too), since an element's `id` is the base of its control's HTML id, which the document must hold once, in a row as anywhere else. A rule's optional `id` is unique among the rules of one element, so the `ruleId` of an issue names one rule. Step ids were already unique; a step and an element may share an id.

    Breaking: a form config that gave two elements, or two rules of one element, the same `id` no longer validates. Rename one.

    Before:

    ```ts
    engine.validateForm({
    	id: 'f',
    	steps: [
    		{
    			id: 's',
    			title: 'S',
    			elements: [
    				{ $type: 'input', id: 'a', name: 'x' },
    				{ $type: 'input', id: 'a', name: 'y' },
    			],
    		},
    	],
    }); // passes, and the two inputs share one HTML id
    ```

    After:

    ```ts
    // throws a FormValidationError with the issue
    // {
    //   path: ['steps', 0, 'elements', 1, 'id'],
    //   message: "Element id 'a' is a duplicate: element ids must be unique.",
    //   code: 'forms/duplicate-element-id',
    //   params: { id: 'a' },
    // }
    ```

- [#525](https://github.com/schema-engine/schema-engine/pull/525) [`e0b16b3`](https://github.com/schema-engine/schema-engine/commit/e0b16b38d4b3b16e321bea519b748d5249b0f4d6) Thanks [@andeeplus](https://github.com/andeeplus)! - The runtime fires `form_unmount` once per unmount, and `form_mount` runs again, for the actions an unmount kept from finishing, when it aborted it before it settled.

    `form_unmount` is for what must happen when a form goes away, such as saving a draft or reporting an abandoned form. The cleanup of `runtime.mount()` starts the pending debounced runs, which it does not abort, so an entry that debounces `form_change` saves what is left without a `form_unmount` item; then it fires `form_unmount` and aborts the triggers in flight. It is fire and forget: its actions get a signal the unmount does not abort, so a request they start finishes after the form is gone, nothing waits for them, and their results do not reach `onActionResults`. `keepalive` and `sendBeacon` matter only when the page itself unloads, which is not an unmount. The trigger takes no options. React's StrictMode, which mounts, unmounts and mounts a form in development, fires it for that unmount too, and so does a DOM move of a Radiant form in production, which runs the same cleanup (and runs `form_mount` again after the move only if the move caught it before it settled). An entry that reports an abandoned form can therefore report a form that is still on the page, so the receiving end must not read one `form_unmount` as the form being gone for good.

    `form_mount` stays once per runtime, but an unmount before its dispatch settled puts back the actions that never started or threw an `AbortError`, so the next mount runs those again and no action whose handler returned (the dispatcher reports each as `skipped`, `cancelled`, `succeeded` or `failed`). Before, StrictMode started the first dispatch, aborted it and dropped its results, and the second mount skipped `form_mount`: a `form_mount` action that fetched prefill data with its `signal` was aborted and never retried, so the form prefilled in production and not in development. The same holds when Radiant moves the element in the DOM. A dispatch that settled, or that a reset aborted, is not repeated.

    Before:

    ```ts
    // StrictMode: form_mount started, aborted by the first cleanup, and never run again
    // nothing fired when a form went away
    ```

    After:

    ```ts
    { id: 'prefill', $type: 'prefill', triggers: ['form_mount'] } // under StrictMode, a run the first unmount aborted runs again on the second mount
    { id: 'leave', $type: 'save_draft', triggers: ['form_unmount'] } // runs once per unmount, results not reported
    ```

- [#618](https://github.com/schema-engine/schema-engine/pull/618) [`d2a4966`](https://github.com/schema-engine/schema-engine/commit/d2a49667ba1aa9008743c58e483158764950efca) Thanks [@andeeplus](https://github.com/andeeplus)! - A field's value declaration (the `value` of its registration, with its refinements) now runs with the field's rules, on the same triggers, instead of only when the whole form is parsed after a submit. What it refuses is the field's error `{ type: 'valueMismatch', source: 'validation', params? }`, with a refinement's `params` and no `message`: the schema's text is the schema library's (Zod's `Invalid input`) or the contract's, in one language, so the form's `formatIssue` words the issue by `type` and `params`, and without one the field is invalid with no text. A contract refine shows under the field with `aria-invalid` and is focused on an invalid submit, in every renderer. It shows and clears only when the form validates the field, as the field's rules do: by `validationMode` (on submit by default, on blur with `'onBlur'`, on each change with `'onChange'`), then, once a submit has reported it, by `reValidateMode` (by default `'onChange'`, so each change checks it again). It runs once no rule reports an error, so a value a rule refuses is reported once, and an optional field left empty skips it. `validateFormValues` runs it too. A value schema that throws fails the submit with `validationFailed`. The form-level `valueMismatch` submission failure remains for what no field holds: a list or group of the wrong shape, an asynchronous value schema and the application's bound schema.

    Breaking: a field's value declaration is now part of every submit of the form state container, `container.submit()` on a server included, and of `validateFormValues`. A posted option that is not listed, or a text for a number field, is the field's `valueMismatch` and the outcome is `invalid`, where before it passed the container's check; a strict submit refuses a value of the wrong kind too. To keep accepting such a value, widen the element's `value` declaration; to word the refusal, add `valueMismatch` to your `formatIssue`.

    Breaking: a value a field's declaration refuses no longer fails the submission as a form-level `valueMismatch` with that path; read it from the field's error, and from `context.invalid` of `form_submit_invalid`.

- [#590](https://github.com/schema-engine/schema-engine/pull/590) [`10c9d51`](https://github.com/schema-engine/schema-engine/commit/10c9d51a15a1639966a083fb4f0ce37a976d3c68) Thanks [@andeeplus](https://github.com/andeeplus)! - Every issue `validateForm` and `safeValidateForm` return now has a stable `code` and its offending data as `params`.

    Layout's checks return a `LayoutIssue` with a `layout/` code: the grid placement and areas checks (`subgridPlacementIssue`, `spanPlacementIssue`, `gridSpanIssues`, `gridTracksIssues`, `areaTemplateIssues`, `areaClaimIssues`), `checkAppearance`, `resolveRecipeView` and a recipe's view schema. `LayoutIssueParams` types the `params` of each code, `LayoutIssueCode` is the union of the codes, and `LayoutIssue` narrows `params` by `code`. A grid line number of 0 is `layout/grid-line-zero`, the issue's `code` in `validateForm`; a direct parse of the grid schema gives a Zod `custom` issue with that code as `params.code`.

    Forms keeps a layout issue's code and params when it lays the issue under the form, and gives its own grid checks a `forms/grid-...` or `forms/subgrid-...` code. Forms' own schema refinements have a `forms/` code instead of Zod's `custom`: `style` (`forms/style-key`, `forms/style-value`), `htmlAttributes` (`forms/html-attributes`), a masked input's `mask` and `definitions` (`forms/mask-pattern`, `forms/mask-definition`, with a `reason`), an async rule's `extraPayload` (`forms/extra-payload-key`) and a rule's `pattern` (`forms/invalid-pattern`). A schema that fails without an issue gives `forms/schema-failed`. The English messages are unchanged. The codes and their params are listed on Forms > Engine.

- [#613](https://github.com/schema-engine/schema-engine/pull/613) [`1d102fb`](https://github.com/schema-engine/schema-engine/commit/1d102fb51db0478a68558ec75080bce38e0f8d51) Thanks [@andeeplus](https://github.com/andeeplus)! - - `MaskedInputFieldSchema` is a plain strict object, so `z.extend` takes it with a new `$type` or a replaced key, as it takes every other default element config schema. Before, its mask check made Zod refuse to replace a key, and `z.safeExtend` refused a new `$type` by type. The check is now `maskedInputConfigCheck`, which `MaskedInputElementContract.schema` applies, so a form validates a `masked-input` as before, with the same `forms/mask-pattern` and `forms/mask-definition` issues. An extension applies it again: `z.extend(MaskedInputFieldSchema, { $type: z.literal('card-number') }).check(maskedInputConfigCheck)`.
    - Breaking: code that validated a config with `MaskedInputFieldSchema` alone no longer gets the mask issues: validate with `MaskedInputElementContract.schema` instead.

- [#631](https://github.com/schema-engine/schema-engine/pull/631) [`2e06dc1`](https://github.com/schema-engine/schema-engine/commit/2e06dc1e23d838e406f784baee28c03b5080bfd2) Thanks [@andeeplus](https://github.com/andeeplus)! - A `masked-input` `definitions` source is read as a Unicode-mode regular expression (the `u` flag), as the built-in `a` slot is, by the config check, the value check (`fitsMask`), the Radiant widget and the shadcn registry's masked input. `{ "A": "\\p{Lu}" }` now takes `Ä` and refuses `a`, `1` and `-`, so `Ä-12` for the mask `A-00` passes in the browser and in a strict submit, where before it was refused as `valueMismatch`. Copy `mask-format.ts` again to get the fix in the registry's widget. A `RegExp` passed to the registry's `MaskedInput` keeps its own flags.

    Breaking: a source that compiles only without the `u` flag, such as `\-` outside a class or `\_`, now fails `validateForm` with `forms/mask-definition` (reason `not-regex`) on its key, instead of reaching a widget. To migrate, write the definition as a Unicode-mode regular expression: drop the needless escape (`-` for `\-`), or put the character in a class (`[\-]`).

- [#614](https://github.com/schema-engine/schema-engine/pull/614) [`50a157d`](https://github.com/schema-engine/schema-engine/commit/50a157dd73944bc17521db47c8ca3ee7eeaa70d2) Thanks [@andeeplus](https://github.com/andeeplus)! - Breaking: `phone-input` now checks the E.164 shape by default: the core `phone` rule is its default rule, so a `phone-input` without rules refuses a value such as `555 1234` on the server and in the browser, with or without a widget. An optional field left empty still passes, a `phone` rule on the element takes the default's place and reports once, and a host's `phone` registration (the copy-in widgets' `libphonenumber-js` check) replaces the core rule. `rules: []` does not remove the default rule. To migrate a form that should not block on the number, add a `phone` rule with `severity: 'warning'` to the element; to drop the check for every `phone-input`, register your own `phone` rule without `defaultFor`.

    The `phone` rule, default or written by the author, ignores spaces, dashes, dots and brackets before it checks E.164, so `+49 30 1234567`, `+49-30-1234567` and `+49 (30) 1234567` pass, and the value is stored and submitted as typed. A number without `+`, with letters, or with too few or too many digits is still refused. `defaultCountry` stays an open string that only the widget reads, as a `libphonenumber-js` region code such as `'DE'`.

    Every `phone-input` now requires an international number, starting with `+` and the calling code: a national number such as `030 1234567` is refused, and `rules: []` does not remove the default rule. `international` only chooses how the widget shows the number: a widget that shows the national format must still write the `+` form.

- [#632](https://github.com/schema-engine/schema-engine/pull/632) [`c273a8d`](https://github.com/schema-engine/schema-engine/commit/c273a8d5bfa5430807d01cdbd246edad488cf94e) Thanks [@andeeplus](https://github.com/andeeplus)! - Every regular expression in a form config is read in Unicode mode (the `u` flag), as masked-input `definitions` are. The `value` of a `pattern` rule, the `pattern` of an `email` rule, and the `protocol` and `hostname` of a `url` rule are now checked by `validateForm` and run on a value in that mode, so `^\p{L}+$` takes `Müller` and refuses the text `p{L}`, and `.` matches an emoji or another astral character whole.

    Breaking: a source that compiles only without the `u` flag, such as `\-` outside a class, `\_`, `\@`, `\:`, or a lone `]` or `{`, now fails `validateForm` with `forms/invalid-pattern` at that option (its message names Unicode mode and the `u` flag). To migrate, write the pattern as a Unicode-mode regular expression: drop the needless escape (`-` for `\-`, `@` for `\@`), and put literal punctuation in a class (`[-]`, `[\]]`, `[{]`).

- [#616](https://github.com/schema-engine/schema-engine/pull/616) [`28887ae`](https://github.com/schema-engine/schema-engine/commit/28887ae379e9b8f8b169b4a26c21506279529c8e) Thanks [@andeeplus](https://github.com/andeeplus)! - - A static element needs no `name`: it holds no value. `BaseStaticSchema` is `BaseFieldSchema` with `name` optional, and `submit` and `submission-alert` extend it, so `{ $type: 'submission-alert' }` validates. Their JSON Schema no longer lists `name` as required, and the element types (`ElementConfig`, `NormalizedElementConfig`) make `name` optional where no engine types the element. An input and a container still require `name`. A static can still take a `name`, such as the submitter name of `submit`.
    - A static element without a name is keyed by its `id` for its `constraints`, under the path of its container. `composeParticipationPath` is that rule, and both renderers use it.
    - `validateForm` refuses an element that has `constraints` but neither a `name` (or only `name: ''`) nor an `id`, with `forms/constraints-without-key` (`{ type }`) at its `constraints`. Breaking: such a config was accepted with its constraints silently ignored, since nothing keyed what they decide; give the element an `id`.
    - Forms React renders an element without a name: before, it threw while it read the element's state. `FormElement` takes a `scopePath`, the path of the enclosing object or row, which `FormElements` passes, so a static without a name follows its constraints as it does in Forms Radiant.

### Patch Changes

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix the exported JSON Schema of an action whose own schema refers to its root from one of its definitions: `#` and `#/properties/...` inside `$defs` or `definitions` pointed at the entry with the engine's keys, so a nested level asked for `id` and `$type`. They now point at the action's arguments, as the same references in its properties do.

- [#537](https://github.com/schema-engine/schema-engine/pull/537) [`cba9997`](https://github.com/schema-engine/schema-engine/commit/cba9997df77aade300d8d5d55ad921c1c27302d4) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix two `async` rules on the same URL reading each other's verdict. The cache held a verdict keyed by `url` and payload only, so a rule with another `expectedResponse` or `message` was served the verdict the first rule's options produced, and rules with another `method` or `headers` shared an answer to a request they never made. The cache now holds the endpoint's answer, keyed by method, URL, headers and payload, and each rule reads it by its own options, so a rule whose request was already answered reuses that answer instead of asking again. A rule's `cacheTTL` is now the oldest cached answer it accepts, whichever rule cached it. Debounced rules of one field that replace each other share the answer the same way.

- [#528](https://github.com/schema-engine/schema-engine/pull/528) [`4d37a60`](https://github.com/schema-engine/schema-engine/commit/4d37a60eea7ca3a596260a92aa0f077c11dc70dc) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix the `async` rule serving one engine's cached answer to another. The answer cache was one per process, keyed by `url` and payload, so an engine whose `fetch` refuses or allowlists was served an answer another engine's `fetch` produced, without calling its own. Each `fetch` now has a cache of its own: an engine built with `createFormEngine({ fetch })` or a CSRF policy reads only answers its `fetch` produced, and engines on the global `fetch` share one cache.

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix an `async` rule with `cacheTTL: 0` reading cached answers for five minutes, the default. `0` now reads no cached answer, and an answer it caches is fresh for no other rule.

- [#542](https://github.com/schema-engine/schema-engine/pull/542) [`93750c8`](https://github.com/schema-engine/schema-engine/commit/93750c8c28e611c817e9258f82766b287be5a34b) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix an `async` rule with `method: 'GET'` never sending the value. A GET request had no body and nothing in its URL, so the endpoint never received `value`, `dependsOn` or `extraPayload` and answered the same for every input. A GET rule now sends the payload as query parameters on its `url`, in the form's one wire format, the entries the `submit` action sends (`formDataEntries`): a nested key has a dotted name (`dependsOn.email=...`, `filter.active=on`), a row of a list of objects an indexed one, and a list of plain values repeats its name (`tags=a&tags=b`). `true` is `on`, and `false`, `null` and an empty object or list send nothing; an endpoint that must tell those apart uses another method, which still sends a JSON body. A parameter the URL already has under a payload key, or a dotted name under one, is replaced, even when that key sends nothing.

- [#527](https://github.com/schema-engine/schema-engine/pull/527) [`539423d`](https://github.com/schema-engine/schema-engine/commit/539423d374dd511653d48e503064d43171d47ef2) Thanks [@andeeplus](https://github.com/andeeplus)! - On a required field that holds only whitespace and invisible characters, format rules (the `string` and `date` categories, such as `email` or a trimming `minLength`) skip that text, as they skip an empty field, so they report nothing beside `required`, whatever the order of the rules. Rules of other categories, such as `async`, still check it. A field without `required` still checks it, so `email` rejects `'   '` and a `minLength` with `trim` rejects ten spaces.

- [#530](https://github.com/schema-engine/schema-engine/pull/530) [`5a41371`](https://github.com/schema-engine/schema-engine/commit/5a4137158c0ae0a88703f8b45ad41f63ab26edea) Thanks [@andeeplus](https://github.com/andeeplus)! - The form runtime checks the values a form starts with, a field's own `defaultValue` and the rows a list starts with included, against what the form declares, as it already checked `defaultValues`. A config default the field refuses (a disabled option, or one it does not offer) is dropped with a warning that names the field, instead of starting the field with a value it then reports as an error. A dropped default of either source falls back to the other's when that one matches; a list whose value is refused, with nothing to fall back to, starts with no rows, not `minItems` of them. The warnings now read "The <source> of these fields do not match what the form declares and are dropped", and the error for a default that cannot be checked "could not be checked and are dropped".

- [#576](https://github.com/schema-engine/schema-engine/pull/576) [`8292128`](https://github.com/schema-engine/schema-engine/commit/8292128bf2cf08a9be70e960ccc09373557d84d9) Thanks [@andeeplus](https://github.com/andeeplus)! - `createFormStateContainer(...).submit()` no longer returns a value posted under the name of an element that holds no value, such as a submit button with a `name`, a container with no children, or a group or an array of only such elements. The container now drops what `engine.submissionSchema(config)` drops: both read one submission shape, and the engine records on each normalized element whether its registration declares a `value`, so a container built from a normalized config needs no element registry. A config the engine did not normalize carries no such record, and its elements are taken to hold a value, as before.

    Before:

    ```ts
    // elements: { $type: 'input', name: 'a' }, { $type: 'submit', name: 'send' }
    container.setValue('a', 'x');
    container.setValue('send', { evil: [1] });
    await container.submit(); // { outcome: 'passed', values: { a: 'x', send: { evil: [1] } } }
    ```

    After:

    ```ts
    await container.submit(); // { outcome: 'passed', values: { a: 'x' } }
    ```

- [#512](https://github.com/schema-engine/schema-engine/pull/512) [`e5f0604`](https://github.com/schema-engine/schema-engine/commit/e5f060409e25b98825d954d4fae2f2d4f9f9d55b) Thanks [@andeeplus](https://github.com/andeeplus)! - The value of a `select`, `combobox`, `radio` and `checkbox-group` holds only options that are not `disabled`, as a native select does not submit one: `engine.submissionSchema` refuses a disabled option, so a submission with one fails and a `defaultValues` entry naming one is dropped with a warning. A field whose every option is disabled accepts no option.

- [#581](https://github.com/schema-engine/schema-engine/pull/581) [`def4850`](https://github.com/schema-engine/schema-engine/commit/def48507e46e1dd3da380a7c2d6e7e6e96ef670a) Thanks [@andeeplus](https://github.com/andeeplus)! - The `drop-zone` contract documents what its `File[]` value is for: a native multipart post, where each file travels as a `Blob` entry. It does not survive a JSON body or a hydration, and its JSON Schema describes each file as `{}`. To upload each file first and submit references, register your own `value` and widget under `drop-zone`, as the new "Upload files before submitting" recipe shows.

- [#529](https://github.com/schema-engine/schema-engine/pull/529) [`5ba3cb9`](https://github.com/schema-engine/schema-engine/commit/5ba3cb90807951d49918647c3c41f7fb5fc05a22) Thanks [@andeeplus](https://github.com/andeeplus)! - `submissionSchema` and `ValuesOf` leave out an object with nothing to submit: the `meta` of a static element named `meta.send` no longer comes back as `meta: {}`, and a named group of only static elements is dropped instead of kept as an empty object. A named container with no children holds no value: `ValuesOf` no longer types it as an empty object. The JSON Schema, and so the agent tool's input schema, has no property for the `meta` object or the group.

- [#564](https://github.com/schema-engine/schema-engine/pull/564) [`9b660e0`](https://github.com/schema-engine/schema-engine/commit/9b660e069aa0fd0687f80d8253c46e5c7f3bd23d) Thanks [@andeeplus](https://github.com/andeeplus)! - Export `optionValue` and `optionList` from `@schema-engine/forms/default-elements`. They are the value declarations of the choice elements: the value of one option that is not `disabled`, as the option declares it, and a list of them in which no option repeats. A custom choice element reuses them for its value instead of writing its own; a control whose keys are text maps a key back to its option first, since the value is the option's own `value` and a number stays a number.

- [#552](https://github.com/schema-engine/schema-engine/pull/552) [`e9da839`](https://github.com/schema-engine/schema-engine/commit/e9da83981d600bcb831b37cdb399d9502cb984a0) Thanks [@andeeplus](https://github.com/andeeplus)! - Read the dotted names of a `gtm_event` action's `includeFormData` as paths. A name such as `address.street` was looked up as a top-level key of the nested values and silently left out; it now sends the value at that path, keyed by the name as written.

- [#622](https://github.com/schema-engine/schema-engine/pull/622) [`78defed`](https://github.com/schema-engine/schema-engine/commit/78defed2201c07acd9b4a8357ab4df934b0f0cbb) Thanks [@andeeplus](https://github.com/andeeplus)! - A multi-step form with no `view` now shows one step at a time in React and Radiant, as its runtime walks it. A form gets no view when the default wizard recipe (`bare-controls`) is not registered, and `validateForm` warns. The renderers painted every step on one page, while the runtime treated the form as a wizard: submit on the first step acted as Next for a step the user could not see, and triggers ran only that step's actions. Now only the current step is painted, and submit, or Enter in a field, moves to the next one. A single-step form, and a form whose view is a single-step or wizard recipe, render as before.

    `isOnePage(recipe)` of `@schema-engine/forms` holds the rule: only a single-step recipe puts every step on one page. `getRenderableSteps` and the runtime both use it, and a custom renderer that decides which steps to show can call it too.

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix the value of `input-otp` accepting characters its `allowedCharacters` does not allow: a server accepted `'abcdef'` for a numeric code that both widgets refuse. The value schema now holds each character to `allowedCharacters` (digits when absent, ASCII letters and digits with `alphanumeric`), in `submissionSchema` and in field validation.

- [#538](https://github.com/schema-engine/schema-engine/pull/538) [`70aaa7e`](https://github.com/schema-engine/schema-engine/commit/70aaa7e19b14c1fe0b2e306562f430b910abc01d) Thanks [@andeeplus](https://github.com/andeeplus)! - A Forms Radiant form rendered on the server no longer shows a default that the browser then drops: a field's `defaultValue` naming a disabled option, a `defaultValues` entry the field refuses, or such a child default in the `minItems` rows seeded for it, which now render empty. The server render and its hydration payload start from the same checked values as the form runtime. `@schema-engine/forms` exports `collectStartValues(engine, config, defaults)`, the values `createFormRuntime` starts its container with, for a renderer that renders a form before its runtime exists. The same `defaultValues` object (or none) checked again for the same config is not reported again, so a form rendered only in the browser warns once.

- [#623](https://github.com/schema-engine/schema-engine/pull/623) [`cdf81c7`](https://github.com/schema-engine/schema-engine/commit/cdf81c7484936b1b8f896bf24cbb8b9d78424466) Thanks [@andeeplus](https://github.com/andeeplus)! - `readOnly` on an element config now keeps the value from the user on every default element, in both renderers: the field stays focusable, in the tab order, submitted and validated, as `disabled` does not, and code still writes the value (a default, `setValue`, a reset). Before, only the text controls (and the Radiant slider) honoured it: a read-only `select`, `radio`, `checkbox`, `switch`, `slider`, `combobox`, `checkbox-group` or `drop-zone` still took the user's pick.

    Forms React: `useFormField` adds `aria-readonly: true` to `fieldProps` when the config is `readOnly`, and a controlled field's `onChange` ignores every write, so any controlled widget, the registry's and your own, keeps its value. The registry's select still opens its list and a pick changes nothing.

    The shadcn registry adds what a control needs beyond that. The number fields pass `readOnly` to Base UI (`readOnly`) or React Aria (`isReadOnly`); the checkbox group marks each checkbox; the Radix combobox stays closed and marks its trigger `aria-readonly`; the date and date range pickers keep the calendar closed; the phone input keeps its country list closed; the drop zone opens no file chooser and takes no drop; and the React Aria checkbox, switch, radio group, checkbox group and combobox take `isReadOnly`. Re-run `shadcn add` for the items you installed to get these: `schema-engine-form-checkbox-group` (and `-radix`, `-aria`), `schema-engine-form-number-field-primitive`, `schema-engine-form-date-picker-primitive`, `schema-engine-form-dropzone-primitive` and `schema-engine-form-phone-primitive` (each with `-radix` and `-aria`), `schema-engine-form-combobox-primitive-radix`, and `schema-engine-form-checkbox-aria`, `schema-engine-form-switch-aria`, `schema-engine-form-radio-aria` and `schema-engine-form-combobox-aria`. The other copied widgets need no update: the ignored `onChange` comes from `useFormField`.

    Forms Radiant: the field (`se-field`, and `FormField`, which takes `readOnly`; `FieldGroup` passes the config's) cancels a press on a checkbox, radio or file input, a radio group's arrow keys and every text edit, and puts the form's value back into a control that changed another way (a pick in a select or combobox, a dropped file) before the form hears it. It marks `aria-readonly` on the control's ARIA target when its role takes it (the select trigger, the combobox input, the radio group, the slider thumb) and on every checkbox and switch, once it runs in the browser. The field carries the config's `readOnly` as `data-se-read-only`, so `read-only` joins the renderer attribute names an appearance axis cannot take (`RENDERER_DATA_ATTRIBUTES`).

- [#566](https://github.com/schema-engine/schema-engine/pull/566) [`61ed704`](https://github.com/schema-engine/schema-engine/commit/61ed704f9e04cac85e8e2869d8eeffd0b184f164) Thanks [@andeeplus](https://github.com/andeeplus)! - Describe the `reset` action by what it does. Its catalog `description` read "Reset form to initial state or defaults", but there is one reset: it now reads "Remove the saved draft and reset the form to its defaults".

- [#515](https://github.com/schema-engine/schema-engine/pull/515) [`4e98530`](https://github.com/schema-engine/schema-engine/commit/4e98530647551db5728b507e740a277ed8e354a9) Thanks [@andeeplus](https://github.com/andeeplus)! - Document how a server keeps the `async` rule from requesting the URL a form author wrote: pass `createFormEngine({ fetch })` a function that allowlists hosts or refuses every request, or register an `async` rule of your own in `validations`, which replaces the built-in one. A refused request means the rule could not run, so the submission does not pass: `container.submit()` rejects with a `FormValidationFailure` (`reason: 'unavailable'`) and on the last step the runtime's `submit()` returns `'failed'` with a `validationFailed` failure. No code change.

- [#541](https://github.com/schema-engine/schema-engine/pull/541) [`59acf52`](https://github.com/schema-engine/schema-engine/commit/59acf5242217eabba089918b91b6b6316e17a85c) Thanks [@andeeplus](https://github.com/andeeplus)! - `collectStartValues(engine, config, defaults)` treats `defaults` of `null` as no defaults, as it does `undefined`. Forms Radiant passes its `defaultValues` element property, which is `null` when unset, and every form rendered without `defaultValues` logged "The defaultValues of these fields do not match what the form declares and are dropped: '(form)': Expected an object."

- [#624](https://github.com/schema-engine/schema-engine/pull/624) [`54a861c`](https://github.com/schema-engine/schema-engine/commit/54a861c0acd4ab018bd7274eab5ae2971b488d1f) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix five cases where form state, start values or `form_change` drifted from the documented rules:

    - A `setValue`, `setValues` or `submit({ values })` that removes the row of the field being visited now ends the visit with no commit, as a row command or a reset does. Before, `getFocusedPath()` still named the removed row, `blur()` of it threw a `missing-row` `FormPathError`, and the next focus fired `field_commit` for the removed row and marked it touched.
    - A list padded to `minItems` past the rows `defaultValues` gives now starts its padded rows with a child's own `defaultValue` where the list's `initialValues` holds a key that field refuses. Before, the padded rows lost the key and the child's valid default was reported as dropped.
    - A strict `submit()` that an edit overtook, and whose retry ends `invalid`, now lists in `refused` the keys of the values the retry validated, not those of the values from before the edit.
    - `form_change` no longer fires with an empty `changed` list when values were edited and put back before `form_mount` settled or while the form was unmounted.
    - A group whose only field is hidden or disabled is now empty for a later `is_empty` constraint. Before, it read as holding that field's key.

- [#529](https://github.com/schema-engine/schema-engine/pull/529) [`5c1893d`](https://github.com/schema-engine/schema-engine/commit/5c1893d98a0f0a68802909fb3debd77f37137b9f) Thanks [@andeeplus](https://github.com/andeeplus)! - `submissionSchema` leaves out an array whose rows hold no value, such as one whose only child is a static element, whose children are all static or that has none: it no longer accepts any row and returns it as submitted, and its JSON Schema has no property for it. `ValuesOf`, which typed those rows `never`, leaves it out too.

- [#513](https://github.com/schema-engine/schema-engine/pull/513) [`f4ecb29`](https://github.com/schema-engine/schema-engine/commit/f4ecb290eab7e2f3539a1f53b968513556b51457) Thanks [@andeeplus](https://github.com/andeeplus)! - `submissionSchema` leaves out a named element whose registration declares no `value`, such as a submit button made with `defineStatic`: `onSubmit` no longer receives a value posted at that name, which is dropped like any key no field declares. The JSON Schema, and so the agent tool's input schema, has no property for it. This matches `ValuesOf`, which already left such an element out.

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix an authored `step` rule much finer than a `number` or `slider` element's `step` (`1e-16` against `1`) taking the place of the derived `step` rule. A step rule now stands in for it only when its step is a whole number of the derived steps, at least one.

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix strict `validateForm` reading lists before it knew they were lists. A constraint on the item of a list of values (`tags.tag`) passed, though the list holds the values and the item is no field, and a list of lists was read as a list of records, so `contains` was refused with the wrong reason. Constraint sources are now read with the container kinds the normalized form has, so the first is `forms/unresolved-constraint-source` and the second passes.

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix the `openapi-3.0` JSON Schema of a submission, which used `const`, a keyword OpenAPI 3.0 does not have: a validator that ignores it read a required checkbox as refusing every value and an optional field as accepting any. For that target the empty values of an optional field and the `false` a required checkbox refuses are now an `enum`, and `null` a nullable string. The draft targets are unchanged.

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix `engine.submissionSchema` of a raw config accepting `false` for a required checkbox or switch. It now reads `falseIsUnanswered` from the element's registration, so a raw config refuses `false` as its normalized form does.

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix a submission turning a value of another kind at a group's name, such as a `Date`, into an empty object that the submission schema then accepted. It now reaches the schema as it is, which refuses it.

- [#512](https://github.com/schema-engine/schema-engine/pull/512) [`9316fa7`](https://github.com/schema-engine/schema-engine/commit/9316fa7d88a1f6a3b2135eed5c83053f5aa9a810) Thanks [@andeeplus](https://github.com/andeeplus)! - The value of a `select` or `combobox` with `multiple`, and of a `checkbox-group`, holds each option once: `engine.submissionSchema` refuses a list that repeats a value with an issue at the list, and its JSON Schema says `uniqueItems: true`.

- [#629](https://github.com/schema-engine/schema-engine/pull/629) [`ffb1b58`](https://github.com/schema-engine/schema-engine/commit/ffb1b58f8753e26c94be8aa4004080d42de43288) Thanks [@andeeplus](https://github.com/andeeplus)! - A validation registration written in place (in `createFormEngine({ validations })`, an element's `validations` or the registry factories) takes `metadata: { name, description }`, as a built-in rule declares it, so a host that re-declares a built-in such as `phone` can copy its `metadata`. Before, `description` failed to compile there.

- [#625](https://github.com/schema-engine/schema-engine/pull/625) [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix the values type of a one-child list whose child has a list default, such as a checkbox group with `defaultValue: ['a']`: it typed the rows as objects, while the form submits the child's values. The type now matches the submission, as for any other one-child list.

- [#591](https://github.com/schema-engine/schema-engine/pull/591) [`ab0386d`](https://github.com/schema-engine/schema-engine/commit/ab0386d62c5ff5630cd6626c88913e016628ddbc) Thanks [@andeeplus](https://github.com/andeeplus)! - A `required` rule with `severity: 'warning'` no longer makes its field required. It reports its warning and never refuses a submission: the submission schema and `ValuesOf` keep the key optional, so `''` is accepted and skips the value schema; a `require` constraint still adds the blocking rule; and `isFieldRequired` returns `false`, so Forms React and Forms Radiant show no required marker and no `aria-required`. `engine.validateElement` refuses a duplicate element id among the element and its children, at the second occurrence and with the code `forms/duplicate-element-id`, as `validateForm` does across a form.

- [#559](https://github.com/schema-engine/schema-engine/pull/559) [`530a48b`](https://github.com/schema-engine/schema-engine/commit/530a48b7c2ec9147adc330f900637f70d0be898d) Thanks [@andeeplus](https://github.com/andeeplus)! - An own `__proto__` key in a JSON config (as `JSON.parse` gives it) now stays a key wherever the config is copied, and never becomes the prototype of the copy. Before, `validateForm` turned such a key in a `defaultValue` into the prototype of the normalized default, so the default was refused and the form started without it. The same could happen to an action entry, whose own schema then read fields from that prototype, to a recipe view merged over its slot defaults, and to a JSON Schema the registry rewrites. The key itself is still never a value of the form: a path segment of `__proto__` is reserved.

- [#630](https://github.com/schema-engine/schema-engine/pull/630) [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00) Thanks [@andeeplus](https://github.com/andeeplus)! - Every package ships its `CHANGELOG.md`, so the breaking changes of a version can be read in `node_modules` and on the npm page.
- Updated dependencies [[`22f9e32`](https://github.com/schema-engine/schema-engine/commit/22f9e32ace4809bc472167a56ffc78cbd182ce4d), [`74aee89`](https://github.com/schema-engine/schema-engine/commit/74aee89281b728916075ccb68195ca53b51a92a6), [`54a861c`](https://github.com/schema-engine/schema-engine/commit/54a861c0acd4ab018bd7274eab5ae2971b488d1f), [`82c66fb`](https://github.com/schema-engine/schema-engine/commit/82c66fb181451921308d9a049e3e7a4073aa416e), [`166feb8`](https://github.com/schema-engine/schema-engine/commit/166feb893cbc8b2b96fd1a2dca022df03c5da0b7), [`0fc35d3`](https://github.com/schema-engine/schema-engine/commit/0fc35d3c20847d270244dd8a5ee01ef3ce05a1da), [`238fc58`](https://github.com/schema-engine/schema-engine/commit/238fc58b637e9e535bf8c9c3f90f3def12865f45), [`10c9d51`](https://github.com/schema-engine/schema-engine/commit/10c9d51a15a1639966a083fb4f0ce37a976d3c68), [`87087fc`](https://github.com/schema-engine/schema-engine/commit/87087fc0f66518e44becee4ad719cb04e3a8d245), [`a40eed8`](https://github.com/schema-engine/schema-engine/commit/a40eed8877e4603f6f491dd3026ea278db90dff8), [`530a48b`](https://github.com/schema-engine/schema-engine/commit/530a48b7c2ec9147adc330f900637f70d0be898d), [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00), [`591cf88`](https://github.com/schema-engine/schema-engine/commit/591cf8810d7d901d487b17a6d8c60a0e67a15c80)]:
    - @schema-engine/actions@0.8.0
    - @schema-engine/layout@0.8.0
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
