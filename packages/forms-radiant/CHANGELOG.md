# @schema-engine/forms-radiant

## 0.12.1

### Patch Changes

- Updated dependencies []:
    - @schema-engine/forms@0.12.1
    - @schema-engine/layout@0.12.1
    - @schema-engine/registry@0.12.1

## 0.12.0

### Minor Changes

- A form that gets a new config keeps the element of every field that is still in the same step and group, so the visitor keeps the focus, the caret and an open popup, and leaving the field still validates and commits it. In React the form no longer remounts, so an effect of an element or of a child of `FormRenderer` does not run again for each config: list what it reads in its dependencies, such as the runtime, or give `FormRenderer` a `key` for a fresh form. `@schema-engine/forms` adds `composeElementKeys` and the runtime's `takeOver()` for renderers and deprecates `composeElementKey`. ([#786](https://github.com/schema-engine/schema-engine/pull/786))

### Patch Changes

- Updated dependencies [[`41f2157`](https://github.com/schema-engine/schema-engine/commit/41f2157d6a9ff00e132d1505963864876691bbdd)]:
    - @schema-engine/forms@0.12.0
    - @schema-engine/layout@0.12.0
    - @schema-engine/registry@0.12.0

## 0.11.0

### Minor Changes

- Breaking: a constrained or bound element now has one host with no box, so `se-constraint`, `.se-form-constraint` and `se-bound` are replaced by `se-element` and `se-live-element`, `data-se-constraint-field` by `data-se-element-path`, `data-se-bound-id` by `data-se-element-id` and `data-se-bound-overlay` by `data-se-element-overlay`; search your CSS, tests and scripts for `se-constraint`, `se-form-constraint`, `se-bound`, `data-se-constraint` and `data-se-bound`. A custom element whose `render` ignores `config.grid` is no longer placed by a wrapper when it is constrained. ([#779](https://github.com/schema-engine/schema-engine/pull/779))

### Patch Changes

- An element with a bound prop or default renders again only when what it was given changes, not on every edit of the form. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- A constrained or bound element takes one box on its grid, so a bound plain element spans its row, and the `class` and `style` of `FormElement` and `FormElements` reach unconstrained elements too. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- A static element, the submit button included, follows a `disable` constraint on it or on a container around it after the form has rendered. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- Updated dependencies [[`93d89e3`](https://github.com/schema-engine/schema-engine/commit/93d89e311e284a2c1c69929f63ad9890f867823c), [`8258141`](https://github.com/schema-engine/schema-engine/commit/825814144dab73b9f9721706a5d9533394a8a4b1), [`8f40922`](https://github.com/schema-engine/schema-engine/commit/8f409225307af8e827ce563e75c3142ef3cdea8c), [`ac48d5d`](https://github.com/schema-engine/schema-engine/commit/ac48d5dce33de396493d425303b916544c54c8aa), [`d3485ea`](https://github.com/schema-engine/schema-engine/commit/d3485ea93384438a5622ec18bee9649ea19772d6), [`0c907ee`](https://github.com/schema-engine/schema-engine/commit/0c907eef05ffbc6208eacdf01252ddb43a7d5312), [`acf766a`](https://github.com/schema-engine/schema-engine/commit/acf766a72b44a8116d5f67e59614ac29b50a6c81), [`4961940`](https://github.com/schema-engine/schema-engine/commit/496194027fdef9430aab146df11c785e1275e569), [`ce1e0ce`](https://github.com/schema-engine/schema-engine/commit/ce1e0cebdd8140cf7dd310b41194ec34bc3be05a)]:
    - @schema-engine/forms@0.11.0
    - @schema-engine/registry@0.11.0
    - @schema-engine/layout@0.11.0

## 0.10.0

### Minor Changes

- A field's `defaultValue` may be bound to a derivation: the field follows the result until the user changes it, `reset` restores the latest one, and the snapshot and `toHydration` list the fields the user took over in `owned`. ([#720](https://github.com/schema-engine/schema-engine/pull/720))
- Breaking: the `options` of `select`, `radio`, `checkbox-group` and `combobox` may now be bound to a derivation (`{ $from }`, read as `[]` until it answers) instead of a list, and a document still writes one or the other: a choice the new list lacks is kept and refused as `valueMismatch` until the user chooses again, and the submission schema, `FormData` decoding and agent tool check a bound choice by type only. `render` of these elements now takes `derived`, so pass `derived: {}` where you call it yourself. A `defineInput` result no longer fits `InputRegistration<'select', S>` when assigned later: annotate the variable that receives the call instead. Check: search your code for calls of `render` of a `select`, `radio`, `checkbox-group` or `combobox` registration and pass `derived: {}`, and for a `defineInput` result assigned to a variable typed `InputRegistration<'select', S>`. ([#718](https://github.com/schema-engine/schema-engine/pull/718))
- An element may bind a prop to a derivation: list it in `bindable` on `defineStatic` or `defineInput`, write `{ $from, path? }` where the document takes a literal, and `render` receives the resolved prop plus a `derived` map of its result (`resolveBoundProps` does the same in a renderer of your own). `RegistryError` has a new code, `invalid-bindable`, and `bound-id` and `bound-overlay` are now reserved appearance axis names. ([#715](https://github.com/schema-engine/schema-engine/pull/715))
- Breaking: a key at the root of a form or in a step that the form does not declare is now the issue `forms/unknown-root-key` or `forms/unknown-step-key` instead of being dropped, and the JSON Schema export closes both with `additionalProperties: false`: move what you keep in a form beside it. `getDerived` is now required on `FormRuntime` and on the `form` of an action context, so a runtime or a test context written by hand supplies it (`() => undefined` when nothing reads a derivation); the same hand-built runtime or action context also needs `container.write` (see the state container change) and `omitSensitive` (see the `auto_save` and `gtm_event` change). Check: run `validateForm` over each stored config for `forms/unknown-root-key` and `forms/unknown-step-key`, and add `getDerived` to every hand-built `FormRuntime` and action context. ([#740](https://github.com/schema-engine/schema-engine/pull/740))
- Forms can compute content from their fields: `defineDerivation` registers a function of named inputs with `createFormEngine({ derivations })`, a form lists entries in `derivations`, and `runtime.getDerived(id)` (`context.form.getDerived` in an action) reads each result. A derivation declared `async: true` may answer with a promise and be debounced, and its `fetch` reaches only the page's origin and the engine's `derivationOrigins`; `validateForm` checks references, `runDerivation` in `@schema-engine/forms/testing` runs one as the engine does, and both debuggers show each status (`showDerived`). ([#704](https://github.com/schema-engine/schema-engine/pull/704))
- Breaking: the JSON Schema export and the authoring text move off `FormEngine` into functions of the new entry `@schema-engine/forms/json-schema`, so an app that only validates and renders a form no longer bundles Zod's JSON Schema converter (the `createFormEngine` bundle is 22 percent smaller, the React app 14 percent, the Radiant app 7 percent). Call `generateFormConfigSchema`, `generateActionConfigSchema`, `generateJSONSchemaCollection`, `getFormConfigStandardSchema`, `getActionConfigStandardSchema`, `getSchemaCatalog`, `describeRecipe`, `describeViewCatalog` and `getAuthoringInstructions` from there with the engine as the first argument, and wrap a `submissionSchema(config)` whose `~standard.jsonSchema` you read in `withJsonSchema(...)`: `SubmissionSchema` no longer extends `StandardJSONSchemaV1`, so passing it to a parameter typed as one stops compiling, and plain JavaScript gets a `TypeError` from the library that reads `jsonSchema`. The `FormConfigSchemaHoist` type leaves the root entry for `@schema-engine/forms/json-schema`. The engine reads a value schema's kind without the converter, which reads a list whose items are a registered or recursive record schema as `rows`, not as a list of values. Check: search your code for `.generateFormConfigSchema(`, `.generateActionConfigSchema(`, `.generateJSONSchemaCollection(`, `.getFormConfigStandardSchema(`, `.getActionConfigStandardSchema(`, `.getSchemaCatalog(`, `.describeRecipe(`, `.describeViewCatalog(` and `.getAuthoringInstructions(` on an engine, for reads of `~standard.jsonSchema` on a `submissionSchema(config)` result, for a `SubmissionSchema` passed as a `StandardJSONSchemaV1`, and for `FormConfigSchemaHoist` imported from the root. ([#752](https://github.com/schema-engine/schema-engine/pull/752))
- `defineControlField` from `@schema-engine/forms-radiant/primitives` draws your own markup around the Radiant UI control of a `select`, `combobox`, `radio`, `checkbox-group` or `slider`, in a custom element of your own that holds the element's value. ([#727](https://github.com/schema-engine/schema-engine/pull/727))
- `FormRenderer` and `se-form-renderer` take an optional `messages` setting that translates the text no config holds, such as clear and remove buttons, the number steppers, the hidden "Required" of a required checkbox group (`messages.required`) and the drop zone prompts. A drop zone now formats file sizes with `Intl.NumberFormat` in `messages.locale`, so `1.00KB` reads `1.00kB`. ([#725](https://github.com/schema-engine/schema-engine/pull/725))
- Breaking: the number input now renders inside an `se-number` host, which is the control of its field: `rui-number-field` sits one level deeper, and `input` and `change` reach the field from `se-number`, whose `value` is a number. Update selectors and listeners that expect `rui-number-field` or its input there. Check: search your styles, tests and scripts for `rui-number-field` and move each selector or listener that targets the number input to `se-number`. ([#725](https://github.com/schema-engine/schema-engine/pull/725))
- A radio, checkbox group, select and combobox render the `description` of an option under its label and link it to the option with `aria-describedby`, so the label alone stays its name and the select trigger and combobox input show the label only. ([#716](https://github.com/schema-engine/schema-engine/pull/716))
- Breaking: `createRadiantFormEngine` is removed, and the Radiant view recipes are opt-in, so an app that names none no longer bundles their shells and blocks (about 20 KiB minified and 5 KiB gzip) and each recipe loads only when you pass it. To upgrade, build the engine with `createFormEngine` from `@schema-engine/forms` and pass the recipes your forms name in `view.$type`, as `createFormEngine({ elements: schemaFormRegistrations, recipes: [WizardRecipe] })` (`radiantRecipes` is all nine). The `RadiantRecipePayload` type moves from `@schema-engine/forms-radiant/primitives` to the package root, beside the recipes it types. A `view` that names a recipe the engine does not hold now fails validation, and a multi-step form with no `view` only logs a warning and renders without a Back button or shell unless the engine has `BareControlsRecipe`. A server-rendered page whose engine module imports only `@schema-engine/forms-radiant/registrations` or `/registrations/lazy` also needs `import '@schema-engine/forms-radiant';` in the module that builds the engine, which registers the form hosts that `createRadiantFormEngine` used to load. Check: search your code for `createRadiantFormEngine`; that each form with a `view` or several steps has its recipe in `recipes` (`BareControlsRecipe` for a multi-step form with no `view`); and that a server-rendered form still upgrades, with no root import missing. ([#755](https://github.com/schema-engine/schema-engine/pull/755))
- A validation check has an optional `signal` that aborts when a newer check of the field replaces it, when the form resets and when the runtime unmounts, and a rule's `fetch` is bound to it. `createAsyncRuleHandler` builds a custom async rule with the built-in rule's debounce and answer cache, and an `onUnavailable` policy of `'block'` or `'pass'`. `engine.validateElement` refuses a `defaultValue` reference on an engine with no derivation registered, as `validateForm` does, and takes the ids of the derivations the field will be used with so a reference to another id is refused too. The signal is made only when a rule reads it, so a form with only synchronous rules does not need `AbortSignal.any`. ([#742](https://github.com/schema-engine/schema-engine/pull/742))
- A Radiant app ships less code. The new `@schema-engine/forms-radiant/registrations/lazy` entry exports `lazySchemaFormRegistrations`, which loads the nine widgets that have a host of their own together on first use, and `loadLazyElements` for a server to await; until a widget arrives its field is read-only and blocks the submit with a `loadPending` issue (`loadFailed` if the chunk fails, the host's tag in `params.tag`), so word both in your `formatIssue`. ([#703](https://github.com/schema-engine/schema-engine/pull/703))
- Peer range change: the `zod` peer of these packages is now `^4.6.6` (was `^4.5.0`). Update zod to 4.6.6 or later: 4.6.5 and earlier let a large array submitted to an array schema exhaust memory (GHSA-mrhx-c7xc-m3w5), and 4.6 also fixes the JSON Schema output of chained checks. Check: `npm ls zod` (or `pnpm why zod`) lists no version below 4.6.6. ([#756](https://github.com/schema-engine/schema-engine/pull/756))

### Patch Changes

- The shipped agent skills and the registry README are corrected against the code: install commands list every peer dependency, and signatures, issue codes and behaviour statements match the packages. ([#721](https://github.com/schema-engine/schema-engine/pull/721))
- Docs: the actions page says where a server check belongs (a validation rule, or `onSubmit`), the derived-content page says what survives a derivation parameter that changes, and the forms-radiant README, quick start and skill say that `@schema-engine/actions` in the install command is a peer of `@schema-engine/forms`. ([#741](https://github.com/schema-engine/schema-engine/pull/741))
- Fix nested arrays: the add button of an array whose only child is an array did nothing, a custom render that copies an array's children broke it, and Forms Radiant took the wrong row shape after hydration and rendered an array inside a row with no rows on the server. ([#726](https://github.com/schema-engine/schema-engine/pull/726))
- Fix an array's add and remove buttons and its required marker ignoring a `disable` or `require` constraint that changes after the form renders. ([#726](https://github.com/schema-engine/schema-engine/pull/726))
- A checkbox group and an input OTP no longer carry `aria-required` or `aria-invalid` on their `group`, which takes neither. Each checkbox or slot is invalid while the field has an error, each slot of a required code is `aria-required`, and a required checkbox group is described as "Required". ([#716](https://github.com/schema-engine/schema-engine/pull/716))
- An app with `declaration: true` can now export `schemaFormRegistrations`, `lazySchemaFormRegistrations` and `radiantRecipes`: `@schema-engine/forms-radiant/registrations` exports the types of the components they render with. ([#729](https://github.com/schema-engine/schema-engine/pull/729))
- Fix a fieldset or other container hidden at first render never showing its fields, and a form with an array throwing when moved in the document (a moved array keeps its rows). Also fix server-rendered array rows, which printed fields their container hides and stopped following constraints after hydration. ([#726](https://github.com/schema-engine/schema-engine/pull/726))
- A checkbox or input the application puts in or beside a control is no longer treated as the field's own: a read-only field leaves it usable, and it is not read as a value or marked invalid. ([#727](https://github.com/schema-engine/schema-engine/pull/727))
- A server-rendered form keeps what the user changed before the scripts loaded or before the app assigned the engine: choices, slider values, dropped files and array rows are no longer replaced by the server's or the config's values. A read-only field goes back to what the server printed, a read-only combobox prints `readonly`, and a multiple choice seeds its default as a list, not comma-joined text. ([#729](https://github.com/schema-engine/schema-engine/pull/729))
- An app with single selects and comboboxes no longer ships Radiant UI's tag group element and its reorder code, about 28 KB minified, which only a multiple select or combobox needs to paint chips. Radiant UI now paints the chips of a multiple select or combobox shortly after the element connects, so a test of yours should wait for them. ([#716](https://github.com/schema-engine/schema-engine/pull/716))
- The server markup now shows the start value of a checkbox, switch, textarea and one-time code on first paint, nothing for a value the form refuses, and the browser adopts it. With JavaScript off, a post carries the default of the checkbox, switch and textarea, while the one-time code, select and combobox post once their scripts run. ([#708](https://github.com/schema-engine/schema-engine/pull/708))
- Raise the peer floors before upgrading: `@ecopages/radiant-ui` from `>=0.8.9` to `>=0.8.13`, and `@ecopages/radiant`, `@ecopages/jsx` and `@ecopages/signals` from `>=0.15.2` to `>=0.15.4`. A single combobox with a value now opens with every option, and a server render of a multiple select or combobox shows its chosen chips before the scripts load, with remove buttons named `Remove {label}`. ([#725](https://github.com/schema-engine/schema-engine/pull/725))
- The Radiant checkbox no longer loads the checkbox-group element, so a form with a single checkbox and no group ships about 7 KB less minified JavaScript (the first load of `lazySchemaFormRegistrations` drops by 7,352 bytes). ([#748](https://github.com/schema-engine/schema-engine/pull/748))
- `findChoiceOption`, `pickChoiceValues`, `hasSettledOptions` and `isSameChoice` are exported: the rule every renderer uses to match a choice widget to the values its options declare. A pick in a multiple choice now drops a held value that no enabled option holds, which the form already refused, once the list is settled (a list still on its way or failed keeps it). ([#723](https://github.com/schema-engine/schema-engine/pull/723))
- The submit button now applies its `style` and `grid` config, in the registry component (re-add it to get the fix) and in Forms Radiant. In Forms Radiant an element with `constraints` no longer gets the block margins of its `grid` config twice, so a custom element that does not apply `grid` to its own host gets none. ([#722](https://github.com/schema-engine/schema-engine/pull/722))
- A wizard keeps keyboard focus when the step changes: after Next, Previous or a jump, both renderers focus the new step's container, announced by its title, instead of dropping focus to the page. The runtime host gains an optional `focusStep(id)`, and each step carries `data-se-step-title`. Focus moves only when it is on the page body or in the form outside the new step. ([#753](https://github.com/schema-engine/schema-engine/pull/753))
- Updated dependencies [[`42f3092`](https://github.com/schema-engine/schema-engine/commit/42f30926398a9567c058f35c7f1925840105e1f9), [`b649d23`](https://github.com/schema-engine/schema-engine/commit/b649d23330c994e469d6fee43af2553816ca936d), [`de51906`](https://github.com/schema-engine/schema-engine/commit/de51906d889c9a73aed39113ac761e6388ea7ad4), [`a4fa07f`](https://github.com/schema-engine/schema-engine/commit/a4fa07fbe64155a33d526d0e6038c16e2c9ad29e), [`bbb4eb4`](https://github.com/schema-engine/schema-engine/commit/bbb4eb4b7cccf0faf35119cfd559f398d4d3d95e), [`d8cb61e`](https://github.com/schema-engine/schema-engine/commit/d8cb61e041ccaf07a0275545a103228e0d0d5e98), [`028e4be`](https://github.com/schema-engine/schema-engine/commit/028e4bee1036495cdd719fbfaa836b20ac0299cd), [`2e6356c`](https://github.com/schema-engine/schema-engine/commit/2e6356c1c85907d65c47cd0dbd60abe94e764b19), [`cf694ba`](https://github.com/schema-engine/schema-engine/commit/cf694ba4d61faf0c1ad436c3bb8aa54f6ad0a8b5), [`b6cd20d`](https://github.com/schema-engine/schema-engine/commit/b6cd20d6359d84d0d03a8b92a7d2247fa93da201), [`22d83b7`](https://github.com/schema-engine/schema-engine/commit/22d83b7ec4ddb5e99fffcead9e9c325d2fbd318c), [`b3ee83e`](https://github.com/schema-engine/schema-engine/commit/b3ee83e4187f99597cef9529b340e78294a6297d), [`d575470`](https://github.com/schema-engine/schema-engine/commit/d575470cf9f871eebca47de2c133b14da11e851f), [`0cb4b5c`](https://github.com/schema-engine/schema-engine/commit/0cb4b5c2bf2cb6ac2f0a052ec8e89f51b612c5e2), [`171dfea`](https://github.com/schema-engine/schema-engine/commit/171dfea26ce55c7780698b9fe07494dd340cad76), [`bbb4eb4`](https://github.com/schema-engine/schema-engine/commit/bbb4eb4b7cccf0faf35119cfd559f398d4d3d95e), [`15c7557`](https://github.com/schema-engine/schema-engine/commit/15c75579e168e8aa76c835c66e9aa01929f79e3e), [`1c8ddd1`](https://github.com/schema-engine/schema-engine/commit/1c8ddd16ea1f82cdb041abf8457c750caef9366c), [`15c7557`](https://github.com/schema-engine/schema-engine/commit/15c75579e168e8aa76c835c66e9aa01929f79e3e), [`b3ee83e`](https://github.com/schema-engine/schema-engine/commit/b3ee83e4187f99597cef9529b340e78294a6297d), [`36858fb`](https://github.com/schema-engine/schema-engine/commit/36858fb56610b14ff082e4238be27d3754444ce4), [`34153b0`](https://github.com/schema-engine/schema-engine/commit/34153b034a8e9f2f3cab26cf3700a1c500406c44), [`83b9db1`](https://github.com/schema-engine/schema-engine/commit/83b9db119e0796205489764a54e559cdc8c0a950), [`2ed69f1`](https://github.com/schema-engine/schema-engine/commit/2ed69f1f4d92295757446c2fde4513f5a9fda185), [`1015f0d`](https://github.com/schema-engine/schema-engine/commit/1015f0d94286e331a9f6a8ef3a579ac182d90488), [`86f4bcd`](https://github.com/schema-engine/schema-engine/commit/86f4bcd68f50b5ca31fa2adbfd5c44ab1991aea8), [`39e459b`](https://github.com/schema-engine/schema-engine/commit/39e459b04d34545e51013fd65feb564822336ff0), [`47edebe`](https://github.com/schema-engine/schema-engine/commit/47edebe10fa8baba22781555d87deb6c1190d65c), [`3d72495`](https://github.com/schema-engine/schema-engine/commit/3d724958d3f1c8640c1ed7062b00cfc0b9068380), [`76160ac`](https://github.com/schema-engine/schema-engine/commit/76160ac80e7282bd373e21225f9e44cb420d9211), [`01d7d14`](https://github.com/schema-engine/schema-engine/commit/01d7d14095adfb97d91d3d63af7b92222fdcfbce)]:
    - @schema-engine/forms@0.10.0
    - @schema-engine/registry@0.10.0
    - @schema-engine/layout@0.10.0

## 0.9.1

### Patch Changes

- `@schema-engine/forms-radiant/primitives` now exports `RequiredMarker` and `fieldRequired`, so a custom control that renders its own label, such as a checkbox, shows and hides the required marker as the built-in checkbox does. ([#676](https://github.com/schema-engine/schema-engine/pull/676))
- A server-rendered select, combobox, radio group, checkbox group and slider now hydrate on the markup the server printed instead of rendering their control again, and a combobox prints its chosen label in its input on the server. The Server rendering page shows how to render a form to a string outside Ecopages, through Radiant's render bridge. ([#677](https://github.com/schema-engine/schema-engine/pull/677))
- A form rendered again after the server refused its post can now show the server's errors. Pass them by field path as `serverErrors` beside `snapshot`. A Radiant server render prints each one in its field and marks the control invalid, so a visitor with JavaScript off reads it, and the container then holds them as server errors that clear when the field is edited. `createFormStateContainer` and `createFormRuntime` take the same option. ([#681](https://github.com/schema-engine/schema-engine/pull/681))
- Updated dependencies [[`8acbcad`](https://github.com/schema-engine/schema-engine/commit/8acbcad457ecda902733945e13bc2f94866669ea), [`27e596e`](https://github.com/schema-engine/schema-engine/commit/27e596e95fe348061586f80253de32511d0d6ee9)]:
    - @schema-engine/forms@0.9.1
    - @schema-engine/layout@0.9.1
    - @schema-engine/registry@0.9.1

## 0.9.0

### Patch Changes

- Pressing the label of a drop zone or a one-time code now focuses its control and no longer ends the field visit, and the label names it. In `forms-radiant` the drop zone's label binds its file input, which carries the only control id, and the one-time code's label binds its first slot and names the group. In the React registry the drop zone's button takes the field's `id`, `ref`, `aria-invalid` and `aria-describedby`, so its label binds it, `setFocus` and a failed submit focus it, and it says when it is invalid; the text it shows (the instructions or the chosen files) describes it, so a chosen file is still announced. Copy the `drop-zone.tsx` primitive again to get the fix. ([#651](https://github.com/schema-engine/schema-engine/pull/651))
- The fieldset of an array element now names the array's description in `aria-describedby`, before its error, so the description is read with the array as it is with every other element. The description takes the id `<id>-description`; before, the fieldset named only the error. ([#660](https://github.com/schema-engine/schema-engine/pull/660))
- Pressing the label of a Radiant select now focuses its trigger, so it keeps the field's visit instead of ending it. The labels of the select and the checkbox group no longer carry a `for` that names no element: `FieldGroup` passes `labelFor={false}` for them, as for the radio group, and `rui-field` names them with `aria-labelledby`. The minimum `@ecopages/radiant-ui` peer is now 0.8.9, the release with those fixes (ecopages/radiant#880, [#887](https://github.com/schema-engine/schema-engine/issues/887)). ([#664](https://github.com/schema-engine/schema-engine/pull/664))
- Updated dependencies [[`7bd5d07`](https://github.com/schema-engine/schema-engine/commit/7bd5d07c9d4f31261f8484c7cd354bb1a769af99), [`5de5a8f`](https://github.com/schema-engine/schema-engine/commit/5de5a8f4c2174982de08ab539217d72a0e89b978), [`a894484`](https://github.com/schema-engine/schema-engine/commit/a894484b40c4f4e595e0dc719b0e6c2086829414), [`0fd4073`](https://github.com/schema-engine/schema-engine/commit/0fd40739d98dab477e98e27deda09e7eba906c87), [`33e8721`](https://github.com/schema-engine/schema-engine/commit/33e8721abf43bbbd0080509236801a7732355b5b), [`7f6b72e`](https://github.com/schema-engine/schema-engine/commit/7f6b72e978ef344049086f203b80c982c764cc5f)]:
    - @schema-engine/forms@0.9.0
    - @schema-engine/registry@0.9.0
    - @schema-engine/layout@0.9.0

## 0.8.1

### Patch Changes

- The packages no longer ship `CHANGELOG.md`; each README links the changelog on GitHub. ([#636](https://github.com/schema-engine/schema-engine/pull/636))
- Updated dependencies [[`2b291b4`](https://github.com/schema-engine/schema-engine/commit/2b291b40aaa2874b84dabcf643bb16b28fde13c2)]:
    - @schema-engine/registry@0.8.1
    - @schema-engine/layout@0.8.1
    - @schema-engine/forms@0.8.1

## 0.8.0

### Breaking changes

- Needs `@ecopages/radiant-ui` 0.8.3 or later ([#544](https://github.com/schema-engine/schema-engine/pull/544)).
- A new config keeps what the user typed; render a new `se-form-renderer` to start fresh ([#607](https://github.com/schema-engine/schema-engine/pull/607)).
- The theme sheet sits in the `schema-engine` cascade layer ([#568](https://github.com/schema-engine/schema-engine/pull/568)).

### Changes

- `FormRenderer` takes `themeStyle` and `snapshot`, `readOnly` works on every element, and server rendering shows the start state ([#603](https://github.com/schema-engine/schema-engine/pull/603), [#575](https://github.com/schema-engine/schema-engine/pull/575), [#623](https://github.com/schema-engine/schema-engine/pull/623), [#627](https://github.com/schema-engine/schema-engine/pull/627)). Config changes: see `@schema-engine/forms`.

## 0.7.0

### Minor Changes

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`8e481da`](https://github.com/schema-engine/schema-engine/commit/8e481daa3899d8641d20a24db52a1cb73f4b7cc7) Thanks [@andeeplus](https://github.com/andeeplus)! - Layout gives every renderer one helper for the attributes and styles of an element on a grid. `gridElement(theme, role, config)` returns `{ className, attributes, style, styleText }` for a `container` (the wrapper a `query: 'container'` theme measures), a `grid`, an `item`, or an `item-container` (an item that is also the container its own grid is measured against), and `cssVariablesToText` writes custom properties as the text of a `style` attribute. `elements` of `getGridVariables` is optional, since only named widths need it. Both forms renderers write their step grids, child grids, grid containers and field hosts through it, and the per-renderer copies are gone. forms-react adds `useLayoutTheme()`, the theme of the engine in context.

    ```tsx
    import { gridElement } from '@schema-engine/layout';

    // Before: classes, data-se-theme and the variables written by hand for each element.
    // After:
    const grid = gridElement(theme, 'grid', { grid: { columns: 2 } });
    const item = gridElement(theme, 'item', { grid: { span: 'all' } });
    <div className={grid.className} {...grid.attributes} style={grid.style}>
    	<div className={item.className} {...item.attributes} style={item.style} />
    </div>;
    ```

    Breaking in forms-radiant: the third parameter of `mergeFieldGridHost(grid?, style?, theme?)` is the layout theme, no longer its id, because the helper reads the theme to write the host. It also returns the host's grid `className` (`se-grid-item`, and `se-subgrid` for a host that sets `grid.subgrid`), so a custom element puts it beside its own classes instead of writing `GRID_ITEM_CLASS` itself.

    ```ts
    // Before
    mergeFieldGridHost(grid, style, engine.getLayout().id);
    // After
    const host = mergeFieldGridHost(grid, style, engine.getLayout());
    // <div class={`se-form-field ${host.className}`} data-se-theme={host.themeId} style={host.style} />
    ```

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

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`3271044`](https://github.com/schema-engine/schema-engine/commit/32710445f9db2ca4a817d46501e6b7921bfdc999) Thanks [@andeeplus](https://github.com/andeeplus)! - Require `@ecopages/jsx`, `@ecopages/radiant` and `@ecopages/signals` 0.15.2 or later. A reactive list hydrates correctly when its first client value is shorter than the server rows, as the step indicators are after a client-side navigation to a form that kept a store. On 0.15.1 the extra server step stayed in the page.

    ```json
    {
    	"peerDependencies": {
    		"@ecopages/jsx": ">=0.15.2",
    		"@ecopages/radiant": ">=0.15.2",
    		"@ecopages/signals": ">=0.15.2"
    	}
    }
    ```

- Updated dependencies [[`31de0b0`](https://github.com/schema-engine/schema-engine/commit/31de0b0427f591a48a0ed417c68cf2b69b10fe89), [`8c96d69`](https://github.com/schema-engine/schema-engine/commit/8c96d691f973d89484f4f9e7ea08e207df367fa7), [`05edcc4`](https://github.com/schema-engine/schema-engine/commit/05edcc4b244995b3898c7f938051b71813baabbe), [`fbcfc8b`](https://github.com/schema-engine/schema-engine/commit/fbcfc8b6483fca44bb55ffa54d6b37e2291ce2f4), [`8e481da`](https://github.com/schema-engine/schema-engine/commit/8e481daa3899d8641d20a24db52a1cb73f4b7cc7), [`fbcba64`](https://github.com/schema-engine/schema-engine/commit/fbcba647d7b1dae923887b2da7eceb8faf1cd1b3), [`e68652a`](https://github.com/schema-engine/schema-engine/commit/e68652aa22c56721d0c348fada478c0b84ca782d), [`a69b1b6`](https://github.com/schema-engine/schema-engine/commit/a69b1b6990eb89d3e46905a62f2b4672815d9ea9), [`534951b`](https://github.com/schema-engine/schema-engine/commit/534951b512d2f1a14f324e6f7949698cdc1e7752), [`180d992`](https://github.com/schema-engine/schema-engine/commit/180d992e19f56c0afa6cc7addf2fd27982ce84fb), [`fd5d32d`](https://github.com/schema-engine/schema-engine/commit/fd5d32d7b539b815644148027f7c18e1e75e0012), [`15c9959`](https://github.com/schema-engine/schema-engine/commit/15c9959004cabae87d258d51373b27ccc3ef949b), [`b150e0a`](https://github.com/schema-engine/schema-engine/commit/b150e0ae706144a37ebac89d793c18b55d4457fa), [`17b345b`](https://github.com/schema-engine/schema-engine/commit/17b345b559964b684f6404b5fb462abd38e7be0e), [`cd58d28`](https://github.com/schema-engine/schema-engine/commit/cd58d28fbe9bc768243a1ebef9f1a1a56318304e), [`d93d30e`](https://github.com/schema-engine/schema-engine/commit/d93d30e8a816249d526f875875277cfbccd7e333)]:
    - @schema-engine/forms@0.7.0
    - @schema-engine/layout@0.7.0
    - @schema-engine/registry@0.7.0

## 0.6.0

### Minor Changes

- [#460](https://github.com/schema-engine/schema-engine/pull/460) [`827a3a7`](https://github.com/schema-engine/schema-engine/commit/827a3a704d84135aa14d4bb4997a15220ddfec37) Thanks [@andeeplus](https://github.com/andeeplus)! - `FieldGroup` is exported from `@schema-engine/forms-radiant/primitives`, with `FieldGroupConfig` and `FieldGroupProps`: the label, required marker, description and error around a control, as the built-in elements draw them. It takes the element's `config`.

    ```tsx
    import { FieldGroup } from '@schema-engine/forms-radiant/primitives';

    render: (config) => (
    	<FieldGroup config={config}>
    		<x-tone name={config.name} id={config.id} disabled={config.disabled} />
    	</FieldGroup>
    );
    ```

    `labelPlacement` is `after` for a switch and `none` for a control that renders its own label. `labelFor={false}` is for a group with no single control, and `defaultValue` seeds a default that is not `config.defaultValue` as it is. The marker shows an authored `required` rule or a `require` constraint, and the field announces `aria-required` for the same.

- [#460](https://github.com/schema-engine/schema-engine/pull/460) [`4ddd2a6`](https://github.com/schema-engine/schema-engine/commit/4ddd2a6fd28aa32f34abe76434c277d38694c53a) Thanks [@andeeplus](https://github.com/andeeplus)! - The package has no third-party runtime dependency: `libphonenumber-js`, `imask` and `country-flag-icons` are gone.

    The masked input is built on Radiant UI's masking. It works from the first keystroke, with no library download, and keeps every digit and the caret when you type in the middle of a value. Its placeholder, when you set none, is the pattern with `_` for each slot. The `masked-input` contract narrows to fixed-width patterns of slots and plain separators, so `{...}` fixed text, `[...]` optional sections, the options `lazy`, `overwrite` and `placeholderChar` and `unmask: 'typed'` are gone (see the `@schema-engine/forms` release note).

    Masks require at least one slot, and definition keys must be Basic Multilingual Plane characters. Masked edits preserve the surrounding slot characters and support supplementary Unicode separators. The renderer publishes IME input when composition ends.

- [#457](https://github.com/schema-engine/schema-engine/pull/457) [`7b39dc7`](https://github.com/schema-engine/schema-engine/commit/7b39dc76e51f09926eddf967d2e7e35132bbd245) Thanks [@andeeplus](https://github.com/andeeplus)! - Each registration from `@schema-engine/forms-radiant/registrations` is its own module, so a bundler that drops unused exports bundles only the widgets of the registrations you name. Native ESM without a bundler (server rendering in Node, say) still evaluates the whole entry. An app importing `InputElementRegistration` alone loads none of the masked and drop-zone inputs.

    The named exports keep the precise types of their widgets (`render` is the component itself). `sideEffects` names only the modules that have a load-time effect (the custom elements, the Radiant UI imports, `dist/index.js` and the stylesheets), and `dist` holds one file per source module instead of hashed chunks, so a bundler can drop every widget you do not name.

    `radiantElements` is removed from `@schema-engine/forms-radiant/registrations`. Use `schemaFormRegistrations` from the package root for every element, or the named registrations for some.

    ```ts
    import { createRadiantFormEngine } from '@schema-engine/forms-radiant';
    import { InputElementRegistration, SelectElementRegistration } from '@schema-engine/forms-radiant/registrations';

    const engine = createRadiantFormEngine({ elements: [InputElementRegistration, SelectElementRegistration] });
    ```

    Each `radiantElements` call maps onto the named registrations or the array:

    | 0.5                            | 0.6                                                                           |
    | ------------------------------ | ----------------------------------------------------------------------------- |
    | `radiantElements.all()`        | `schemaFormRegistrations`                                                     |
    | `radiantElements.get('input')` | `InputElementRegistration`                                                    |
    | `radiantElements.get(type)`    | `schemaFormRegistrations.find((registration) => registration.$type === type)` |
    | `radiantElements.has(type)`    | `schemaFormRegistrations.some((registration) => registration.$type === type)` |
    | `radiantElements.keys()`       | `schemaFormRegistrations.map((registration) => registration.$type)`           |

- [#460](https://github.com/schema-engine/schema-engine/pull/460) [`7cbbe56`](https://github.com/schema-engine/schema-engine/commit/7cbbe56141d016fde97cf4a570dce6f8a1e9a62f) Thanks [@andeeplus](https://github.com/andeeplus)! - The phone input is copy-in source, and `libphonenumber-js` and `country-flag-icons` are no longer dependencies. Install `libphonenumber-js`, copy the files from the [Phone input](/docs/forms-radiant/phone-input) page and register `PhoneInputElementRegistration` beside `schemaFormRegistrations`. The copy shows the country's ISO code instead of a flag, so there is no flag request and no `unsafeHtml`. `schemaFormRegistrations` holds 17 elements; `PhoneInputElementRegistration` is removed from `/registrations` and `createRadiantPhoneValidationRegistration` from the root. A `phone-input` element with no registration fails as an element the engine does not register.

    ```diff
      import { createRadiantFormEngine, schemaFormRegistrations } from '@schema-engine/forms-radiant';
    + import { PhoneInputElementRegistration } from './form-elements/radiant-phone-input';
    - const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
    + const engine = createRadiantFormEngine({ elements: [...schemaFormRegistrations, PhoneInputElementRegistration] });
    ```

    Validation changes with it. Without the copy, a `phone` rule on any element checks E.164 syntax only, so `+9991234567` now passes where 0.5 with `schemaFormRegistrations` rejected it. A custom `phone-input` binding no longer gets an implicit `phone` rule. To keep the full number check without the widget, on a client or a headless server, register the copy's validation alone:

    ```ts
    import { createPhoneValidationRegistration } from './form-elements/radiant-phone-number';
    const engine = createFormEngine({ elements, validations: [createPhoneValidationRegistration()] });
    ```

    For a phone field with no library, use `{ $type: 'input', type: 'tel', rules: [{ $type: 'phone' }] }`.

- [#460](https://github.com/schema-engine/schema-engine/pull/460) [`0df8674`](https://github.com/schema-engine/schema-engine/commit/0df8674d47e8738eeb5269024fabedd11ff11264) Thanks [@andeeplus](https://github.com/andeeplus)! - The package needs `@ecopages/radiant-ui` 0.8.2 or later: its peer range rises from `>=0.6.2` to `>=0.8.2`, and those for `@ecopages/radiant`, `@ecopages/jsx` and `@ecopages/signals` from `>=0.12.0` to `>=0.15.1`.

    The name and the disabled state of a field live on its control, as Radiant UI 0.8 reads them. `FormField` and `FormFieldElement` lose `name` and `disabled`: the field finds its control, registers it with the form under the control's `name`, and writes nothing onto it except the `disabled` attribute, when a `disable` or `enable` constraint or a disabled container around the field changes it. A custom control follows its `disabled` attribute. A custom element does not need the field to name it, but it must carry its own `name`: a control with no name is not registered with the form, and Radiant UI warns about it once in development. A custom control reflects its `name` property to the attribute, so renaming it moves its registration at once.

    ```diff
      render: (config) => (
    -   <FormField name={config.name} disabled={config.disabled}>
    +   <FormField>
          <RuiLabel>{config.label}</RuiLabel>
    -     <RuiInput />
    +     <RuiInput name={config.name} disabled={config.disabled} />
          <RuiFieldError />
        </FormField>
      ),
    ```

    Inside the new `FieldGroup` too, the control takes `name` and `disabled` from the config, as every built-in element does. Select `se-field[name="..."]` by its control (`[name="..."]`) in your own tests and styles.

    `registerFieldControl` loses its `submission` option, because the field no longer names anything: delete `submission: 'none'`, `'host'` or `'native'` from a custom control's registration.

    ```diff
      registerFieldControl('x-tone', {
        read: (host) => host.value,
        write: (host, value) => { host.value = String(value); },
    -   submission: 'host',
      });
    ```

    A form-associated control submits itself under its `name`. Also changed by Radiant UI 0.8: the number element is a native `input type="number"`, so its `input` and `change` events come from the inner input, and Select and Combobox are form-associated. Radiant UI's own release notes list the rest, including that its themes follow the system color scheme unless you set `color-scheme` or `.light` on an ancestor.

- [#456](https://github.com/schema-engine/schema-engine/pull/456) [`d87a667`](https://github.com/schema-engine/schema-engine/commit/d87a667b4ba52e9be042c5841ffa43362289ce27) Thanks [@andeeplus](https://github.com/andeeplus)! - The entries follow the renderer layout shared with forms-react: `.`, `/primitives`, `/debugger` and `/debugger.css` mean the same in both, and forms-radiant adds `/registrations` and `/index.css`. Each export has one import path.

    - What you build elements and recipes from is on `@schema-engine/forms-radiant/primitives`. `defineRecipe`, `FormElements`, `FormElementsProps`, `FormShellProps`, `FormShellComponent`, `FormMeta` and the `RadiantRecipeAdapterPayload`, `RadiantRecipePayload` and `RadiantRecipeSlotFactory` types move there from the package root. `formInstanceContext`, `formEngineContext` and their `FormInstanceContextValue` and `FormEngineContextValue` types, `combineHandlers` and `mergeFieldGridHost` move there from `/contexts` and `/hooks`, which are removed. Importing `defineRecipe` no longer loads the built-in recipes.
    - `FormDebugger`, `FormDebuggerElement` and `FormDebuggerProps` move from the package root to `@schema-engine/forms-radiant/debugger`, and their styles move out of `index.css` into `@schema-engine/forms-radiant/debugger.css`. An app that does not render the debugger no longer registers `se-form-debugger`, loads its badge or ships its styles.
    - `FormInstance` and `RecipeRenderer` are no longer exported: render forms with `FormRenderer`.
    - `defineRecipeSpec` and `DEFAULT_WIZARD_RECIPE` are no longer re-exported from the root: import them from `@schema-engine/forms/recipes` and `@schema-engine/forms`.

    ```diff
    - import { defineRecipe, defineRecipeSpec, DEFAULT_WIZARD_RECIPE, type FormShellProps, FormDebugger } from '@schema-engine/forms-radiant';
    - import { formInstanceContext } from '@schema-engine/forms-radiant/contexts';
    - import { combineHandlers } from '@schema-engine/forms-radiant/hooks';
    + import { defineRecipe, type FormShellProps, formInstanceContext, combineHandlers } from '@schema-engine/forms-radiant/primitives';
    + import { FormDebugger } from '@schema-engine/forms-radiant/debugger';
    + import { defineRecipeSpec } from '@schema-engine/forms/recipes';
    + import { DEFAULT_WIZARD_RECIPE } from '@schema-engine/forms';
    ```

    ```css
    @import '@schema-engine/forms-radiant/index.css';
    /* only while debugging */
    @import '@schema-engine/forms-radiant/debugger.css';
    ```

- [#447](https://github.com/schema-engine/schema-engine/pull/447) [`5714552`](https://github.com/schema-engine/schema-engine/commit/5714552399a90f1f31ec74df5cbb30c2e83a0892) Thanks [@andeeplus](https://github.com/andeeplus)! - **Zod `^4.5.0` is required.** The peer range of `zod` was `^4.0.17`, which promised more than the packages work with: Zod before 4.2.0 has no Standard JSON Schema target names and no `~standard.jsonSchema`, and the JSON Schema export of the forms engine needs Zod 4.5.0, where the catalog ids of a schema are written as `$defs` entries. Update `zod` to 4.5.0 or later.

    ```json
    // before
    { "peerDependencies": { "zod": "^4.0.17" } }
    // after
    { "peerDependencies": { "zod": "^4.5.0" } }
    ```

### Patch Changes

- [#459](https://github.com/schema-engine/schema-engine/pull/459) [`736ca5c`](https://github.com/schema-engine/schema-engine/commit/736ca5c807abc57d1dc362fa0997dbd306bb49f2) Thanks [@andeeplus](https://github.com/andeeplus)! - Diagnostics are plain tagged `console` messages, and `@ecopages/logger` is no longer a dependency. They no longer include submitted values, saved drafts, analytics event data, an action's returned data or a thrown value that is not an `Error`. The debug messages, which nothing could turn on, are removed.

- [#460](https://github.com/schema-engine/schema-engine/pull/460) [`afac6ad`](https://github.com/schema-engine/schema-engine/commit/afac6ad0a7e0df59d481b4cc8ef80a5b28937a1d) Thanks [@andeeplus](https://github.com/andeeplus)! - The number element renders its default as the `value` attribute of its input, so the default is the input's step base when there is no `min`: a default of 1.5 with `step: 1` no longer leaves an untouched field blocked by a native step mismatch, on the server and after hydration.

    Text typed into a server-rendered control before its script loads is kept, as Radiant UI 0.8.2 adopts it: the form publishes it as the visitor's change instead of overwriting it with the server's value. A `masked-input` reads it through the mask first.

    A field applies the constraints of the new path when its control is renamed, which Radiant UI 0.8.2 applies at once, and it keeps the `disabled` a control carries of its own per control, so a control that replaces another keeps it, a `disable` constraint that was active when the form rendered is released with the constraint, and a control that loses its name is released from the `disabled` and the requirement of its old path.

- [#460](https://github.com/schema-engine/schema-engine/pull/460) [`05b3433`](https://github.com/schema-engine/schema-engine/commit/05b3433299d6f479e50ead5e4ceb469e994b7900) Thanks [@andeeplus](https://github.com/andeeplus)! - Text typed into a server-rendered `masked-input` before its script loads reaches the form whichever of the elements upgrading and the engine being bound comes first. Bound after the upgrade, which is the usual order in an app, the container's value used to overwrite the text. The host now marks the text it kept as `:state(restored)`, which is how Radiant UI tells a form-associated control holds a value the form did not write, so the field publishes it as the visitor's change when it registers.

- [#455](https://github.com/schema-engine/schema-engine/pull/455) [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077) Thanks [@andeeplus](https://github.com/andeeplus)! - The published packages resolve under `node16` and `nodenext` module resolution, and declare what they are.

    - The declaration files write their relative imports with an extension (`./types.js`), so a consumer on `node16` or `nodenext` finds the exports of `@schema-engine/actions`, `forms`, `forms-react`, `layout` and `forms-radiant`, where the entry resolved to no exports. `@schema-engine/forms-radiant` no longer writes `export * from './recipes/index.d.ts'`, which was an error (TS2846) for a project with `skipLibCheck: false`.
    - Upgrade every Schema Engine package you use to 0.6 together: the six share one version, and a 0.6 package does not work with a 0.5 one.
    - `@schema-engine/actions` has an `exports` map (`.` and `./package.json`) with only the `import` condition, as the other packages had in 0.5, so `require('@schema-engine/actions')` throws `ERR_PACKAGE_PATH_NOT_EXPORTED`. The packages are ESM: from CommonJS, load them with `import()`. `@schema-engine/registry` exports `./package.json`.
    - No package declares an `engines` field. 0.5 declared `node: ^24.22.0 || >=26.0.0`.
    - `@schema-engine/forms-radiant` no longer lists `@schema-engine/actions` as a dependency, which nothing imported.

- Updated dependencies [[`736ca5c`](https://github.com/schema-engine/schema-engine/commit/736ca5c807abc57d1dc362fa0997dbd306bb49f2), [`1f80c6b`](https://github.com/schema-engine/schema-engine/commit/1f80c6b001fcdbf0b6b038e799bea6aceba62844), [`7d5319a`](https://github.com/schema-engine/schema-engine/commit/7d5319a367314501965b5813ec37b12ecb9cad11), [`b75f9bb`](https://github.com/schema-engine/schema-engine/commit/b75f9bb5b6e158a846773c394660450e00fa26ca), [`42aa01a`](https://github.com/schema-engine/schema-engine/commit/42aa01a3e0703b75144f871cbe3e0c113612ee6d), [`d19f372`](https://github.com/schema-engine/schema-engine/commit/d19f372888cbde7ea812583a2d51c9d78762ec85), [`bacef31`](https://github.com/schema-engine/schema-engine/commit/bacef3173f05807b5fed658655d401558450d04c), [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077), [`5addcce`](https://github.com/schema-engine/schema-engine/commit/5addcceecabfc0d94580435217ce13fc566a3410), [`612d332`](https://github.com/schema-engine/schema-engine/commit/612d33213af7d9a1d2a71ebf7ccddf8279c492c7), [`80e9cab`](https://github.com/schema-engine/schema-engine/commit/80e9cab742178fddd421b754a4f368b5ce4b7f26), [`7e86306`](https://github.com/schema-engine/schema-engine/commit/7e86306754c0e1689205c33cafba9fdc07d37aff), [`56381d9`](https://github.com/schema-engine/schema-engine/commit/56381d9d82a9b50a6ac5d9723354a82984de8609), [`5714552`](https://github.com/schema-engine/schema-engine/commit/5714552399a90f1f31ec74df5cbb30c2e83a0892)]:
    - @schema-engine/forms@0.6.0
    - @schema-engine/layout@0.6.0
    - @schema-engine/registry@0.6.0

## 0.5.3

### Patch Changes

- [#427](https://github.com/schema-engine/schema-engine/pull/427) [`73787a2`](https://github.com/schema-engine/schema-engine/commit/73787a276e113037ad03122a90ef880ef936d0e4) Thanks [@andeeplus](https://github.com/andeeplus)! - Bind the elements to the contracts of `@schema-engine/forms/default-elements` instead of defining their schemas again. The 18 `*.types.ts` files now re-export the schemas, types, examples and `xFieldValue` declarations that moved to `@schema-engine/forms` (every name they exported is still exported from the same file, and the `Props` type of each component stays here), and `radiantElements`, a registry made with `bindRegistry(defaultElementContracts, ...)`, adds the Radiant component of each element and the phone input's own validation. Every `XElementRegistration` (and `schemaFormRegistrations`, `FieldSetRegistration`, `ArrayElementRegistration`) is still exported from the same places, now taken from `radiantElements`: the same registration with the same `schema`, and its `schema`, `metadata` and value declaration are shared by identity with the contract. Its type is the contract merged with the Radiant binding rather than `InputRegistration<...>`; it is assignable to it.

    The metadata description of several elements changes to the description shared with the other renderer, the `masked-input` value accepts a number or a date with `unmask: 'typed'` as well as text, and the package now depends on `@schema-engine/registry` (already a dependency of `@schema-engine/forms`).

- [#422](https://github.com/schema-engine/schema-engine/pull/422) [`bd9ad38`](https://github.com/schema-engine/schema-engine/commit/bd9ad38ce401866f163b102c131ecd2ff9e19538) Thanks [@andeeplus](https://github.com/andeeplus)! - `FormController` gains `wizard` and `submission`, signals over the form's wizard (`FormWizard`) and submission that read `undefined` while the form has no runtime and follow the runtime the instance replaces, and `clearSubmission()`. An element no longer needs `formInstanceContext` and `contextSelector` to build a stepper or read the submission. `formInstanceContext` and `FormInstanceContextValue` stay exported from `@schema-engine/forms-radiant/contexts` for the custom blocks and recipes of a renderer; `FormInstanceContextValue` now extends `FormWizard`, with the same fields as before.

- [#429](https://github.com/schema-engine/schema-engine/pull/429) [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75) Thanks [@andeeplus](https://github.com/andeeplus)! - The slot schemas of a recipe spec can be any Standard Schema that validates synchronously: Zod Mini, Valibot or one you write with `standardSchema`. `defineProtocolRecipeSpec` and `defineRecipeSpec` build the view schema themselves, so a spec no longer needs `zod/mini`. A recipe registration carries the slot schemas as `slotSchemas`, and `createRecipeRegistry` (so `createFormEngine`) throws when they do not list exactly the recipe's `slots`, or one is not a Standard Schema. `bindRecipe`, `readSlotConfig`, `getSlotConfig`, `defineFormRecipe`, `defineRecipe` (React and Radiant), `useViewConfig` and `RadiantRecipePayload` take any Standard Schema instead of a Zod one. Specs with Zod Mini slot schemas need no change: the same call gives the same types for `view`, `slotDefaults` and `getSlotConfig`, and the same JSON Schema. In the JSON Schema export, a Zod slot is exported in full, a slot that provides Standard JSON Schema (`~standard.jsonSchema`) is exported as what it returns, and any other slot (Valibot, or a hand-written one without `jsonSchema`) is listed as an open object (`additionalProperties: {}`) with the `appearance` values the recipe declares for it. `@schema-engine/forms-react` and `@schema-engine/forms-radiant` now depend on `@standard-schema/spec` for these types.

    Breaking, and shipped as a patch while the packages have no users outside this repository:

    - `spec.schema` and `recipe.schema` are no longer Zod schemas, so `.parse`, `.safeParse`, `.shape` and passing them to `z.toJSONSchema`, `z.extend` or `z.safeExtend` fail. Validate with `safeParseStandardSchema(spec.schema, view)` from `@schema-engine/registry` (or `safeParseNode`), get a JSON Schema from the forms engine (`describeRecipe`, `generateJSONSchemaCollection`), and compose from `spec.slotSchemas`.
    - `RecipeViewSchema<TType, TSlots>` is now a `StandardSchemaV1<Input, Output>`, not a `ZodMiniObject`. Read its types with `StandardSchemaV1.InferInput` and `InferOutput`.
    - `appearanceAxes` on a slot whose schema input has no `appearance` key is a compile error, for every slot schema and not only strict Zod objects. A non-strict `z.object` slot without an `appearance` key used to pass, because it dropped the key instead of rejecting it; it now fails to compile. The runtime check that probed the schema for the key is gone, since Standard Schema reports no issue codes to probe with, and `resolveRecipeView` removes `appearance` before the slot schema parses. A spec cast past the types now fails only at compile time. Migration: add `appearance: z.optional(AppearanceConfigSchema)` (or the library's equivalent) to the slot schema, or use a loose object; a hand-written slot states its input type with `standardSchema<TOutput, TInput>`.
    - Messages changed. A key the recipe does not declare is an issue at that key (`Recipe 'x' does not accept view key 'y'. Allowed: ...`) and not an `unrecognized_keys` issue at the view. A bad `slotDefaults` entry reads `slotDefaults.<slot> is invalid: <path>: <message>`, with the message of the slot library and the offending key in the path (an unknown key a library reports on the object, as Zod does, is named at the key).

- [#425](https://github.com/schema-engine/schema-engine/pull/425) [`2b3ae61`](https://github.com/schema-engine/schema-engine/commit/2b3ae61d13c8a8dfaead4d3fef1d74e2566c2011) Thanks [@andeeplus](https://github.com/andeeplus)! - Under a layout theme with `grid: { query: 'container' }`, both renderers wrap each grid (a step's, and the inner grid of each fieldset and array row) in an element with the `se-grid-container` class, so the breakpoints follow the width of the grid's wrapper and a nested grid follows its own. A theme that queries the window renders the markup it always did. `ChildGrid`, exported from `@schema-engine/forms-react/primitives` and `@schema-engine/forms-radiant/primitives`, lays out the children of a container element you write: it renders the grid and, under a container theme, its wrapper. `useChildGridProps` (forms-react) and `mergeChildrenGridHost` (forms-radiant) are removed from the public API: use `ChildGrid`, which renders the same grid and, under a container theme, the wrapper its breakpoints need (a breaking removal shipped as a patch, like the `useFormWizard` rename). The shadcn registry's fieldset and array rows use `ChildGrid`. The Radiant stylesheet drops a `form.rui-form:has(> .se-form-elements)` rule that no markup matched.

- [#426](https://github.com/schema-engine/schema-engine/pull/426) [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375) Thanks [@andeeplus](https://github.com/andeeplus)! - A fieldset with `grid: { subgrid: true }` lays its fields on the column tracks and gap of the grid it sits in, so they line up with the fields around it. `ChildGrid` takes either `elements` or `subgrid` (passing both is a type error) for a container you write: with `subgrid` it renders the grid with the `se-subgrid` class, no inline track variables and, in container mode, no `se-grid-container` wrapper. A `ChildGrid` without it, and a step's grid, count the widths of the children of a subgrid element among their own. In both renderers a subgrid fieldset is a `div` with `role="group"` labelled by its legend, instead of a `<fieldset>`, because Chromium cannot make a fieldset a subgrid; the shadcn registry adds a `FieldLegend` primitive for it. The Radiant one keeps the fieldset's border and padding, so its legend is a heading row rather than a gap in the border, and the first and last columns are inset by that border and padding. A subgrid fieldset behind a constraint puts the class on the constraint host too. Forms without `subgrid` render the markup they did.
- Updated dependencies [[`5220973`](https://github.com/schema-engine/schema-engine/commit/5220973b4ef4a1c766deae90754448d0354f7c3c), [`bd9ad38`](https://github.com/schema-engine/schema-engine/commit/bd9ad38ce401866f163b102c131ecd2ff9e19538), [`8c6eb8b`](https://github.com/schema-engine/schema-engine/commit/8c6eb8b24e431faed08eaa31d815e364557a310b), [`73787a2`](https://github.com/schema-engine/schema-engine/commit/73787a276e113037ad03122a90ef880ef936d0e4), [`81147d5`](https://github.com/schema-engine/schema-engine/commit/81147d5b685f74ea6aecff1ec9cc803808ec284f), [`5311534`](https://github.com/schema-engine/schema-engine/commit/5311534a1d22902fa95174e455bbcafa0f38eda2), [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375), [`61750ae`](https://github.com/schema-engine/schema-engine/commit/61750ae1c1739331d93590d4b745cff7847fdbcc), [`81147d5`](https://github.com/schema-engine/schema-engine/commit/81147d5b685f74ea6aecff1ec9cc803808ec284f), [`a2a2fc7`](https://github.com/schema-engine/schema-engine/commit/a2a2fc7360c46c2b25c78ed259173434a5ea8ccf), [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375), [`ea85297`](https://github.com/schema-engine/schema-engine/commit/ea85297cf18cb1c4d267d57d0637c29a0eedde30), [`02f21c9`](https://github.com/schema-engine/schema-engine/commit/02f21c9ddc51e0b1d7712854707580f5b4e895d0), [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75), [`67e2556`](https://github.com/schema-engine/schema-engine/commit/67e25562959cc0242a56a59ec8d982f6e21fc93b), [`bdff897`](https://github.com/schema-engine/schema-engine/commit/bdff897952056ea0a4033e014692f5afc78c96d0), [`40a3d6f`](https://github.com/schema-engine/schema-engine/commit/40a3d6f8f111ebcd00cad0e72d056d5aa3710488), [`a719ba4`](https://github.com/schema-engine/schema-engine/commit/a719ba4e773cd3223bb7e4e6723e82a1006d1874), [`e1813af`](https://github.com/schema-engine/schema-engine/commit/e1813af3efa2c20e93f3a790651dc29a5115d2d0), [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75)]:
    - @schema-engine/forms@0.5.3
    - @schema-engine/layout@0.5.2
    - @schema-engine/actions@0.5.2
    - @schema-engine/registry@0.5.2

## 0.5.2

### Patch Changes

- [#408](https://github.com/schema-engine/schema-engine/pull/408) [`1adccc7`](https://github.com/schema-engine/schema-engine/commit/1adccc70f2fe81361510df0723e9149559673ae7) Thanks [@andeeplus](https://github.com/andeeplus)! - Cards, the hero form, fieldsets, array rows, the drop zone and the debugger timeline now round their corners with Radiant UI's `--radius-container` instead of `--radius-control`, so a theme can round controls fully (pill) without turning cards into ellipses. With the default Radiant UI radius pack, containers are slightly rounder (5.6px instead of 4.2px).
- Updated dependencies []:
    - @schema-engine/forms@0.5.2

## 0.5.1

### Patch Changes

- [#396](https://github.com/schema-engine/schema-engine/pull/396) [`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39) Thanks [@andeeplus](https://github.com/andeeplus)! - Drop the `typescript` peer dependency. JavaScript projects no longer install TypeScript with Schema Engine, and TypeScript 6 and later no longer warn.

- [#405](https://github.com/schema-engine/schema-engine/pull/405) [`17652b3`](https://github.com/schema-engine/schema-engine/commit/17652b3db0ee517515da7addb4431f80689a6f31) Thanks [@andeeplus](https://github.com/andeeplus)! - Require `@ecopages/radiant-ui` 0.6.2 or later, which shows the error border on a select or combobox in an invalid field.
- Updated dependencies [[`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39), [`31caacb`](https://github.com/schema-engine/schema-engine/commit/31caacb15911743031a4fd79ba5453a2003d9927), [`174a427`](https://github.com/schema-engine/schema-engine/commit/174a42755c3295a34d3e7a2c35c2be6616158433)]:
    - @schema-engine/actions@0.5.1
    - @schema-engine/layout@0.5.1
    - @schema-engine/forms@0.5.1
