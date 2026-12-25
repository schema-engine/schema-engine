# @schema-engine/forms-react

## 0.12.1

### Patch Changes

- A field whose config has no `id` now gets one React generates, the same on the server and in the browser, so its label, description and error belong to its own control instead of sharing `undefined-error` with every other such field; fields you copied and your own widgets get it with the package, and `fieldProps.id` is now always a string. Copy the Radix or React Aria number field, and in a React Aria app the select, date picker, date range picker and drop zone too, again only if your configs add, change or remove an `id` while the form is on the page. ([#790](https://github.com/schema-engine/schema-engine/pull/790))
- Updated dependencies []:
    - @schema-engine/forms@0.12.1
    - @schema-engine/layout@0.12.1

## 0.12.0

### Minor Changes

- A form that gets a new config keeps the element of every field that is still in the same step and group, so the visitor keeps the focus, the caret and an open popup, and leaving the field still validates and commits it. In React the form no longer remounts, so an effect of an element or of a child of `FormRenderer` does not run again for each config: list what it reads in its dependencies, such as the runtime, or give `FormRenderer` a `key` for a fresh form. `@schema-engine/forms` adds `composeElementKeys` and the runtime's `takeOver()` for renderers and deprecates `composeElementKey`. ([#786](https://github.com/schema-engine/schema-engine/pull/786))

### Patch Changes

- Updated dependencies [[`41f2157`](https://github.com/schema-engine/schema-engine/commit/41f2157d6a9ff00e132d1505963864876691bbdd)]:
    - @schema-engine/forms@0.12.0
    - @schema-engine/layout@0.12.0

## 0.11.0

### Patch Changes

- The React Aria combobox now stays open when opened from the keyboard while it spans the width of the page. The phone input's popup and the Base UI combobox's no longer overflow a narrow page either: copy the combobox and phone input primitives again to get the fixes. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- The Base UI select no longer changes the form's value when its list of options changes: it wrote an empty value, restored the default over a pick, or dropped held values of a multiple select. Copy the select and the multiple select primitive again to get the fix. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- The slider's thumb is now described by the field's description and error, marked invalid, focused by a failed submit and `setFocus`, takes `autoFocus` and shows a focus ring, as far as the Base UI, Radix and React Aria ports each lacked it, and a `max` of 0 is no longer read as 100. Copy the slider again to get the fix: it now comes with a slider primitive that renders its library's own parts, so style that file; your `ui/slider` is no longer used. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- The date range popup now stays within a narrow or short page and scrolls inside when it must, and so does the phone input's list of countries on a short one; before, parts of them could not be reached. Copy the date picker and phone input primitives again to get the fix. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- A derived result read inside a Suspense boundary that hydrates after the form mounted no longer causes a hydration mismatch. The runtime gains `getServerDerived(id)`, the result as it was before mount, for a renderer's server snapshot. ([#779](https://github.com/schema-engine/schema-engine/pull/779))
- A shadcn install now brings items and packages of one release: each registry item names the tag of its release on the items it depends on, and asks for the matching version range of `@schema-engine/forms`, `forms-react`, `layout`, `actions` and `registry`, so an app on an older package is upgraded with the items. Pin a release with `shadcn add 'schema-engine/schema-engine/schema-form#@schema-engine/registry@<version>'`. ([#767](https://github.com/schema-engine/schema-engine/pull/767))
- Updated dependencies [[`93d89e3`](https://github.com/schema-engine/schema-engine/commit/93d89e311e284a2c1c69929f63ad9890f867823c), [`8258141`](https://github.com/schema-engine/schema-engine/commit/825814144dab73b9f9721706a5d9533394a8a4b1), [`8f40922`](https://github.com/schema-engine/schema-engine/commit/8f409225307af8e827ce563e75c3142ef3cdea8c), [`ac48d5d`](https://github.com/schema-engine/schema-engine/commit/ac48d5dce33de396493d425303b916544c54c8aa), [`d3485ea`](https://github.com/schema-engine/schema-engine/commit/d3485ea93384438a5622ec18bee9649ea19772d6), [`0c907ee`](https://github.com/schema-engine/schema-engine/commit/0c907eef05ffbc6208eacdf01252ddb43a7d5312), [`acf766a`](https://github.com/schema-engine/schema-engine/commit/acf766a72b44a8116d5f67e59614ac29b50a6c81), [`4961940`](https://github.com/schema-engine/schema-engine/commit/496194027fdef9430aab146df11c785e1275e569), [`ce1e0ce`](https://github.com/schema-engine/schema-engine/commit/ce1e0cebdd8140cf7dd310b41194ec34bc3be05a)]:
    - @schema-engine/forms@0.11.0
    - @schema-engine/layout@0.11.0

## 0.10.0

### Minor Changes

- `useFormField(config, { controlled: true })` now ignores its `onChange` while the field is `disabled`, as while `readOnly` (write such a field from code with `setValue`), and takes an `onChange` option that it calls after writing. Replace the now deprecated `combineHandlers(onChange, yours)` with `{ controlled: true, onChange: yours }`, and upgrade the packages before re-adding a controlled field from the registry. ([#723](https://github.com/schema-engine/schema-engine/pull/723))
- A field's `defaultValue` may be bound to a derivation: the field follows the result until the user changes it, `reset` restores the latest one, and the snapshot and `toHydration` list the fields the user took over in `owned`. ([#720](https://github.com/schema-engine/schema-engine/pull/720))
- Breaking: the `options` of `select`, `radio`, `checkbox-group` and `combobox` may now be bound to a derivation (`{ $from }`, read as `[]` until it answers) instead of a list, and a document still writes one or the other: a choice the new list lacks is kept and refused as `valueMismatch` until the user chooses again, and the submission schema, `FormData` decoding and agent tool check a bound choice by type only. `render` of these elements now takes `derived`, so pass `derived: {}` where you call it yourself. A `defineInput` result no longer fits `InputRegistration<'select', S>` when assigned later: annotate the variable that receives the call instead. Check: search your code for calls of `render` of a `select`, `radio`, `checkbox-group` or `combobox` registration and pass `derived: {}`, and for a `defineInput` result assigned to a variable typed `InputRegistration<'select', S>`. ([#718](https://github.com/schema-engine/schema-engine/pull/718))
- An element may bind a prop to a derivation: list it in `bindable` on `defineStatic` or `defineInput`, write `{ $from, path? }` where the document takes a literal, and `render` receives the resolved prop plus a `derived` map of its result (`resolveBoundProps` does the same in a renderer of your own). `RegistryError` has a new code, `invalid-bindable`, and `bound-id` and `bound-overlay` are now reserved appearance axis names. ([#715](https://github.com/schema-engine/schema-engine/pull/715))
- Breaking: a key at the root of a form or in a step that the form does not declare is now the issue `forms/unknown-root-key` or `forms/unknown-step-key` instead of being dropped, and the JSON Schema export closes both with `additionalProperties: false`: move what you keep in a form beside it. `getDerived` is now required on `FormRuntime` and on the `form` of an action context, so a runtime or a test context written by hand supplies it (`() => undefined` when nothing reads a derivation); the same hand-built runtime or action context also needs `container.write` (see the state container change) and `omitSensitive` (see the `auto_save` and `gtm_event` change). Check: run `validateForm` over each stored config for `forms/unknown-root-key` and `forms/unknown-step-key`, and add `getDerived` to every hand-built `FormRuntime` and action context. ([#740](https://github.com/schema-engine/schema-engine/pull/740))
- Forms can compute content from their fields: `defineDerivation` registers a function of named inputs with `createFormEngine({ derivations })`, a form lists entries in `derivations`, and `runtime.getDerived(id)` (`context.form.getDerived` in an action) reads each result. A derivation declared `async: true` may answer with a promise and be debounced, and its `fetch` reaches only the page's origin and the engine's `derivationOrigins`; `validateForm` checks references, `runDerivation` in `@schema-engine/forms/testing` runs one as the engine does, and both debuggers show each status (`showDerived`). ([#704](https://github.com/schema-engine/schema-engine/pull/704))
- Breaking: the JSON Schema export and the authoring text move off `FormEngine` into functions of the new entry `@schema-engine/forms/json-schema`, so an app that only validates and renders a form no longer bundles Zod's JSON Schema converter (the `createFormEngine` bundle is 22 percent smaller, the React app 14 percent, the Radiant app 7 percent). Call `generateFormConfigSchema`, `generateActionConfigSchema`, `generateJSONSchemaCollection`, `getFormConfigStandardSchema`, `getActionConfigStandardSchema`, `getSchemaCatalog`, `describeRecipe`, `describeViewCatalog` and `getAuthoringInstructions` from there with the engine as the first argument, and wrap a `submissionSchema(config)` whose `~standard.jsonSchema` you read in `withJsonSchema(...)`: `SubmissionSchema` no longer extends `StandardJSONSchemaV1`, so passing it to a parameter typed as one stops compiling, and plain JavaScript gets a `TypeError` from the library that reads `jsonSchema`. The `FormConfigSchemaHoist` type leaves the root entry for `@schema-engine/forms/json-schema`. The engine reads a value schema's kind without the converter, which reads a list whose items are a registered or recursive record schema as `rows`, not as a list of values. Check: search your code for `.generateFormConfigSchema(`, `.generateActionConfigSchema(`, `.generateJSONSchemaCollection(`, `.getFormConfigStandardSchema(`, `.getActionConfigStandardSchema(`, `.getSchemaCatalog(`, `.describeRecipe(`, `.describeViewCatalog(` and `.getAuthoringInstructions(` on an engine, for reads of `~standard.jsonSchema` on a `submissionSchema(config)` result, for a `SubmissionSchema` passed as a `StandardJSONSchemaV1`, and for `FormConfigSchemaHoist` imported from the root. ([#752](https://github.com/schema-engine/schema-engine/pull/752))
- A stored record loads with the bound defaults its user wrote by hand still theirs: `createFormRuntime` takes `owned` and `reset(values, { owned })` (also through `useFormContext().reset`) takes the same list, as the `owned` of a snapshot gives it. `@schema-engine/forms-react` adds `useDerived(id)`, a hook for the result of a derivation outside a bound prop, which the form debugger now uses. ([#741](https://github.com/schema-engine/schema-engine/pull/741))
- A validation check has an optional `signal` that aborts when a newer check of the field replaces it, when the form resets and when the runtime unmounts, and a rule's `fetch` is bound to it. `createAsyncRuleHandler` builds a custom async rule with the built-in rule's debounce and answer cache, and an `onUnavailable` policy of `'block'` or `'pass'`. `engine.validateElement` refuses a `defaultValue` reference on an engine with no derivation registered, as `validateForm` does, and takes the ids of the derivations the field will be used with so a reference to another id is refused too. The signal is made only when a rule reads it, so a form with only synchronous rules does not need `AbortSignal.any`. ([#742](https://github.com/schema-engine/schema-engine/pull/742))
- Peer range change: the `zod` peer of these packages is now `^4.6.6` (was `^4.5.0`). Update zod to 4.6.6 or later: 4.6.5 and earlier let a large array submitted to an array schema exhaust memory (GHSA-mrhx-c7xc-m3w5), and 4.6 also fixes the JSON Schema output of chained checks. Check: `npm ls zod` (or `pnpm why zod`) lists no version below 4.6.6. ([#756](https://github.com/schema-engine/schema-engine/pull/756))

### Patch Changes

- The shipped agent skills and the registry README are corrected against the code: install commands list every peer dependency, and signatures, issue codes and behaviour statements match the packages. ([#721](https://github.com/schema-engine/schema-engine/pull/721))
- Fix nested arrays: the add button of an array whose only child is an array did nothing, a custom render that copies an array's children broke it, and Forms Radiant took the wrong row shape after hydration and rendered an array inside a row with no rows on the server. ([#726](https://github.com/schema-engine/schema-engine/pull/726))
- A native `select`, radio or checkbox bound with `useFormField` now writes the value its option declares, so a number stays a number. A single `select` also follows options that change, and shows nothing chosen, instead of its first option, for a value no option has. ([#729](https://github.com/schema-engine/schema-engine/pull/729))
- Docs: the README, quick start and skill say that `@schema-engine/actions` and `@schema-engine/registry` in the install command are peers of `@schema-engine/forms`, which `@schema-engine/forms-react` does not import itself, and that the `onChange` option of a controlled field also hears a single value it already holds, never a list it already holds. ([#737](https://github.com/schema-engine/schema-engine/pull/737))
- The hero shell now has a dark backdrop and white text of its own, so its header stays readable without a background image and in a dark theme. ([#717](https://github.com/schema-engine/schema-engine/pull/717))
- In a Radix app the date, date range and phone country buttons now render (they were empty), the multiple combobox opens its list in view, its chips remove their own option and not while disabled, and the registry type-checks. The Radix slider is now the registry's own, over `radix-ui`, so its thumb is named by the field label; restyle it in the copied file if your `ui/slider` was customized. ([#717](https://github.com/schema-engine/schema-engine/pull/717))
- The React Aria port of the shadcn registry (`schema-form-aria` and its recipes) now builds in a shadcn app on the React Aria base: buttons take `isDisabled` and `onPress`, the date, date range and phone country popovers use shadcn's `PopoverTrigger` and `Popover`, the date pickers use its calendar of `@internationalized/date` values (an optional date or range has a Clear button), and the select, radio, slider and switch fields pass only props their components have. An invalid date, range or drop zone marks itself with `data-invalid`, since React Aria's `Button` drops `aria-invalid`. Re-add the aria items you use; `shadcn add` deletes nothing, so delete `components/ui/schema-engine/components/calendar.tsx` and `popover-button.tsx` from an existing React Aria install (both fail the type check), and `react-day-picker` can be removed. ([#759](https://github.com/schema-engine/schema-engine/pull/759))
  Check: that `components/ui/schema-engine/components/calendar.tsx` and `popover-button.tsx` are gone from your React Aria app, and that `tsc --noEmit` passes.
- Registry date and date range pickers use the `calendar` of the app's shadcn install, as their item already declared, and no longer install a calendar copy of their own that nothing imported (delete `components/ui/schema-engine/components/calendar.tsx` after re-adding). A drop zone field now shows why a file was refused (too large, too small, not accepted) and keeps the files of the selection that fit, and the React Aria drop zone applies `accept` and the size bounds to a drop and to the file chooser alike. An empty date range field shows empty From and To segments, not today, and takes a date typed one segment at a time. ([#758](https://github.com/schema-engine/schema-engine/pull/758))
- In the shadcn registry, a multiple select says which options are chosen and stays open over picks (a Radix one takes the keyboard into its list), the Base UI and Radix comboboxes name their list and popup by the field label, the React Aria combobox's open and chip remove buttons work, and a read-only or disabled select or combobox closes its list, changes nothing and no longer calls your `onChange`. Re-add your choice and slider fields, and the select and combobox element items with their primitives (the select installs a new `multiple-select` one), or the field fails to type-check on `labelId`. ([#719](https://github.com/schema-engine/schema-engine/pull/719))
- In the shadcn registry, the date popovers, the Base UI slider and the Base UI and Radix combobox buttons are named by their field label, the phone country button and list by `react-phone-number-input`'s own `labels`, calling codes are readable, and the drop zone no longer nests its file input in its button. Re-add those items to get the fixes. ([#717](https://github.com/schema-engine/schema-engine/pull/717))
- `findChoiceOption`, `pickChoiceValues`, `hasSettledOptions` and `isSameChoice` are exported: the rule every renderer uses to match a choice widget to the values its options declare. A pick in a multiple choice now drops a held value that no enabled option holds, which the form already refused, once the list is settled (a list still on its way or failed keeps it). ([#723](https://github.com/schema-engine/schema-engine/pull/723))
- The submit button now applies its `style` and `grid` config, in the registry component (re-add it to get the fix) and in Forms Radiant. In Forms Radiant an element with `constraints` no longer gets the block margins of its `grid` config twice, so a custom element that does not apply `grid` to its own host gets none. ([#722](https://github.com/schema-engine/schema-engine/pull/722))
- A wizard keeps keyboard focus when the step changes: after Next, Previous or a jump, both renderers focus the new step's container, announced by its title, instead of dropping focus to the page. The runtime host gains an optional `focusStep(id)`, and each step carries `data-se-step-title`. Focus moves only when it is on the page body or in the form outside the new step. ([#753](https://github.com/schema-engine/schema-engine/pull/753))
- Updated dependencies [[`42f3092`](https://github.com/schema-engine/schema-engine/commit/42f30926398a9567c058f35c7f1925840105e1f9), [`b649d23`](https://github.com/schema-engine/schema-engine/commit/b649d23330c994e469d6fee43af2553816ca936d), [`de51906`](https://github.com/schema-engine/schema-engine/commit/de51906d889c9a73aed39113ac761e6388ea7ad4), [`a4fa07f`](https://github.com/schema-engine/schema-engine/commit/a4fa07fbe64155a33d526d0e6038c16e2c9ad29e), [`bbb4eb4`](https://github.com/schema-engine/schema-engine/commit/bbb4eb4b7cccf0faf35119cfd559f398d4d3d95e), [`d8cb61e`](https://github.com/schema-engine/schema-engine/commit/d8cb61e041ccaf07a0275545a103228e0d0d5e98), [`028e4be`](https://github.com/schema-engine/schema-engine/commit/028e4bee1036495cdd719fbfaa836b20ac0299cd), [`2e6356c`](https://github.com/schema-engine/schema-engine/commit/2e6356c1c85907d65c47cd0dbd60abe94e764b19), [`cf694ba`](https://github.com/schema-engine/schema-engine/commit/cf694ba4d61faf0c1ad436c3bb8aa54f6ad0a8b5), [`b6cd20d`](https://github.com/schema-engine/schema-engine/commit/b6cd20d6359d84d0d03a8b92a7d2247fa93da201), [`22d83b7`](https://github.com/schema-engine/schema-engine/commit/22d83b7ec4ddb5e99fffcead9e9c325d2fbd318c), [`b3ee83e`](https://github.com/schema-engine/schema-engine/commit/b3ee83e4187f99597cef9529b340e78294a6297d), [`d575470`](https://github.com/schema-engine/schema-engine/commit/d575470cf9f871eebca47de2c133b14da11e851f), [`0cb4b5c`](https://github.com/schema-engine/schema-engine/commit/0cb4b5c2bf2cb6ac2f0a052ec8e89f51b612c5e2), [`171dfea`](https://github.com/schema-engine/schema-engine/commit/171dfea26ce55c7780698b9fe07494dd340cad76), [`bbb4eb4`](https://github.com/schema-engine/schema-engine/commit/bbb4eb4b7cccf0faf35119cfd559f398d4d3d95e), [`15c7557`](https://github.com/schema-engine/schema-engine/commit/15c75579e168e8aa76c835c66e9aa01929f79e3e), [`1c8ddd1`](https://github.com/schema-engine/schema-engine/commit/1c8ddd16ea1f82cdb041abf8457c750caef9366c), [`15c7557`](https://github.com/schema-engine/schema-engine/commit/15c75579e168e8aa76c835c66e9aa01929f79e3e), [`b3ee83e`](https://github.com/schema-engine/schema-engine/commit/b3ee83e4187f99597cef9529b340e78294a6297d), [`36858fb`](https://github.com/schema-engine/schema-engine/commit/36858fb56610b14ff082e4238be27d3754444ce4), [`34153b0`](https://github.com/schema-engine/schema-engine/commit/34153b034a8e9f2f3cab26cf3700a1c500406c44), [`83b9db1`](https://github.com/schema-engine/schema-engine/commit/83b9db119e0796205489764a54e559cdc8c0a950), [`2ed69f1`](https://github.com/schema-engine/schema-engine/commit/2ed69f1f4d92295757446c2fde4513f5a9fda185), [`1015f0d`](https://github.com/schema-engine/schema-engine/commit/1015f0d94286e331a9f6a8ef3a579ac182d90488), [`86f4bcd`](https://github.com/schema-engine/schema-engine/commit/86f4bcd68f50b5ca31fa2adbfd5c44ab1991aea8), [`39e459b`](https://github.com/schema-engine/schema-engine/commit/39e459b04d34545e51013fd65feb564822336ff0), [`47edebe`](https://github.com/schema-engine/schema-engine/commit/47edebe10fa8baba22781555d87deb6c1190d65c), [`3d72495`](https://github.com/schema-engine/schema-engine/commit/3d724958d3f1c8640c1ed7062b00cfc0b9068380), [`76160ac`](https://github.com/schema-engine/schema-engine/commit/76160ac80e7282bd373e21225f9e44cb420d9211), [`01d7d14`](https://github.com/schema-engine/schema-engine/commit/01d7d14095adfb97d91d3d63af7b92222fdcfbce)]:
    - @schema-engine/forms@0.10.0
    - @schema-engine/layout@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies [[`8acbcad`](https://github.com/schema-engine/schema-engine/commit/8acbcad457ecda902733945e13bc2f94866669ea), [`27e596e`](https://github.com/schema-engine/schema-engine/commit/27e596e95fe348061586f80253de32511d0d6ee9)]:
    - @schema-engine/forms@0.9.1
    - @schema-engine/layout@0.9.1

## 0.9.0

### Patch Changes

- The label of a field now names the select and the slider of the React Aria port. A React Aria `Select` is named by its value, which hid the label's `for`, and React Aria logged a missing-label warning; the select now passes the label's id (`<id>-label`, set through the new `labelId` of `FieldGroup`) as `aria-labelledby`, so the trigger's name is its value followed by the label. The slider sets `aria-label` to the label's text, since React Aria names its thumb from the slider's own label. The registry sources are copied into apps, so copy the React Aria `form-select` and `form-slider` elements and the shared `field` primitive again. ([#660](https://github.com/schema-engine/schema-engine/pull/660))
- The label of the React Aria slider no longer points its `for` at the slider's root `div`, which no label labels. React Aria gives the thumb's input an id that no prop sets, so the label names the slider (through the slider's `aria-label`, as before) and focuses nothing, like the label of a radio group. The registry sources are copied into apps, so copy the React Aria `form-slider` element again. ([#663](https://github.com/schema-engine/schema-engine/pull/663))
- The group of an array element now names the array's description and error in `aria-describedby`, and its `FieldHint` takes `descriptionProps` and `errorProps` like every other element, so a `minItems` error and the description are read with the array and `aria-describedby` names only elements that exist. The group carries no `aria-invalid`, since its role takes none and its rows are valid fields. The registry sources are copied into apps, so copy the `form-array-elements` element again. ([#660](https://github.com/schema-engine/schema-engine/pull/660))
- The label of an array element now names the array. Its `for` pointed at the array's `id`, which no element carried, so the label named nothing. The label takes the id `<id>-label` and has no `for`, and the box that holds the rows and the add button is a `group` with `aria-labelledby` that id. The registry sources are copied into apps, so copy the `form-array-elements` element again. ([#657](https://github.com/schema-engine/schema-engine/pull/657))
- A field's `aria-describedby` now names elements that exist. Before, `useFormField` pointed the control at `<id>-error`, but no registry element gave the error that id, so the error was never read as the control's description, and the field's `description` was not named at all. `useFormField` returns `descriptionProps` (`{ id }`, `null` while the config has no `description`) beside `errorProps`, and `aria-describedby` lists both ids. `FieldGroup` and `FieldHint` take `descriptionProps` and `errorProps` and give them to the description and the error; with `display="alternate"` the description stays in the document, hidden, while the error replaces it. The registry sources are copied into apps, so copy the changed ones again: `primitives/field.tsx`, the `number-field` and `combobox` primitives of your port, and every `form-*` element (the combobox, number, checkbox group and, in the React Aria port, the slider and checkbox group, now pass `aria-describedby` to their control). A widget of your own passes `errorProps` and `descriptionProps` to the elements that show the texts: `{errorProps && <p {...errorProps}>{error}</p>}`. ([#654](https://github.com/schema-engine/schema-engine/pull/654))
- The drop zone's button is a button to role queries and assistive technology again. react-dropzone's `getRootProps()` gave it `role="presentation"`, so the zone now passes `role: 'button'`, and the label's text is part of its name. The registry sources are copied into apps, so copy the shared `drop-zone` primitive again. ([#663](https://github.com/schema-engine/schema-engine/pull/663))
- The label of a checkbox group or a radio group now names the group. Its `for` pointed at the group's `id` (a `div`, which a label does not label) or, in the React Aria port's checkbox group, at an id no element carried, so the group had no accessible name. The label takes the id `<id>-label` and has no `for`; the group takes `aria-labelledby` that id. The Radix combobox primitive takes the `id` its field gives it (on its trigger or chips input), so the label of a Radix combobox no longer points at a missing id. The registry sources are copied into apps, so copy the changed ones again: the `form-checkbox-group` and `form-radio` elements (in the React Aria port too) and the Radix `combobox` primitive. ([#657](https://github.com/schema-engine/schema-engine/pull/657))
- Pressing the label of a drop zone or a one-time code now focuses its control and no longer ends the field visit, and the label names it. In `forms-radiant` the drop zone's label binds its file input, which carries the only control id, and the one-time code's label binds its first slot and names the group. In the React registry the drop zone's button takes the field's `id`, `ref`, `aria-invalid` and `aria-describedby`, so its label binds it, `setFocus` and a failed submit focus it, and it says when it is invalid; the text it shows (the instructions or the chosen files) describes it, so a chosen file is still announced. Copy the `drop-zone.tsx` primitive again to get the fix. ([#651](https://github.com/schema-engine/schema-engine/pull/651))
- A control whose field has an error now says it is invalid. The number field primitives of the Base UI, React Aria and Radix ports dropped the `aria-invalid` the field gives them, so an invalid number field was never announced as invalid; they take it now, on the input that takes `aria-describedby`. Each checkbox of a checkbox group (the `group` role takes no `aria-invalid`, so the options carry it), the combobox's input (the Radix primitive too) and, in the React Aria port, the checkbox, switch, radio group and combobox did not pass it either. The registry sources are copied into apps, so copy the changed ones again: the `number-field` primitive of your port, the Radix `combobox` primitive, and the `form-checkbox-group` and `form-combobox` elements (in the React Aria port also `form-checkbox`, `form-switch`, `form-radio` and `form-select`). The React Aria `Select` now takes `isInvalid`, which React Aria shows as `data-invalid` on the select, not as `aria-invalid` on its trigger; React Aria's `Slider` has no invalid state. ([#657](https://github.com/schema-engine/schema-engine/pull/657))
- Updated dependencies [[`7bd5d07`](https://github.com/schema-engine/schema-engine/commit/7bd5d07c9d4f31261f8484c7cd354bb1a769af99), [`5de5a8f`](https://github.com/schema-engine/schema-engine/commit/5de5a8f4c2174982de08ab539217d72a0e89b978), [`a894484`](https://github.com/schema-engine/schema-engine/commit/a894484b40c4f4e595e0dc719b0e6c2086829414)]:
    - @schema-engine/forms@0.9.0
    - @schema-engine/layout@0.9.0

## 0.8.1

### Patch Changes

- The packages no longer ship `CHANGELOG.md`; each README links the changelog on GitHub. ([#636](https://github.com/schema-engine/schema-engine/pull/636))
- Updated dependencies [[`2b291b4`](https://github.com/schema-engine/schema-engine/commit/2b291b40aaa2874b84dabcf643bb16b28fde13c2)]:
    - @schema-engine/layout@0.8.1
    - @schema-engine/forms@0.8.1

## 0.8.0

### Breaking changes

- `focusProps` replaces `fieldProps.onBlur` ([#505](https://github.com/schema-engine/schema-engine/pull/505)).
- A new config keeps what the user typed; pass a new `key` to start fresh ([#607](https://github.com/schema-engine/schema-engine/pull/607)).
- The theme sheet sits in the `schema-engine` cascade layer ([#568](https://github.com/schema-engine/schema-engine/pull/568)).

### Changes

- `FormRenderer` takes `themeStyle` and `snapshot`, `readOnly` works on every element, and the shadcn registry has fixes ([#603](https://github.com/schema-engine/schema-engine/pull/603), [#575](https://github.com/schema-engine/schema-engine/pull/575), [#623](https://github.com/schema-engine/schema-engine/pull/623)). Config changes: see `@schema-engine/forms`.

## 0.7.0

### Minor Changes

- [#483](https://github.com/schema-engine/schema-engine/pull/483) [`dc0a4a0`](https://github.com/schema-engine/schema-engine/commit/dc0a4a0f484a88e2a622e649cc0f7de0b4aca30d) Thanks [@andeeplus](https://github.com/andeeplus)! - Remove `useLayoutThemeId()`. The id of the layout theme is `useLayoutTheme().id`, so the package had two ways to read one value.

    Before:

    ```ts
    const themeId = useLayoutThemeId();
    ```

    After:

    ```ts
    const themeId = useLayoutTheme().id;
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

- Updated dependencies [[`31de0b0`](https://github.com/schema-engine/schema-engine/commit/31de0b0427f591a48a0ed417c68cf2b69b10fe89), [`8c96d69`](https://github.com/schema-engine/schema-engine/commit/8c96d691f973d89484f4f9e7ea08e207df367fa7), [`05edcc4`](https://github.com/schema-engine/schema-engine/commit/05edcc4b244995b3898c7f938051b71813baabbe), [`fbcfc8b`](https://github.com/schema-engine/schema-engine/commit/fbcfc8b6483fca44bb55ffa54d6b37e2291ce2f4), [`8e481da`](https://github.com/schema-engine/schema-engine/commit/8e481daa3899d8641d20a24db52a1cb73f4b7cc7), [`fbcba64`](https://github.com/schema-engine/schema-engine/commit/fbcba647d7b1dae923887b2da7eceb8faf1cd1b3), [`e68652a`](https://github.com/schema-engine/schema-engine/commit/e68652aa22c56721d0c348fada478c0b84ca782d), [`a69b1b6`](https://github.com/schema-engine/schema-engine/commit/a69b1b6990eb89d3e46905a62f2b4672815d9ea9), [`534951b`](https://github.com/schema-engine/schema-engine/commit/534951b512d2f1a14f324e6f7949698cdc1e7752), [`180d992`](https://github.com/schema-engine/schema-engine/commit/180d992e19f56c0afa6cc7addf2fd27982ce84fb), [`fd5d32d`](https://github.com/schema-engine/schema-engine/commit/fd5d32d7b539b815644148027f7c18e1e75e0012), [`cd58d28`](https://github.com/schema-engine/schema-engine/commit/cd58d28fbe9bc768243a1ebef9f1a1a56318304e), [`d93d30e`](https://github.com/schema-engine/schema-engine/commit/d93d30e8a816249d526f875875277cfbccd7e333)]:
    - @schema-engine/forms@0.7.0
    - @schema-engine/layout@0.7.0

## 0.6.0

### Minor Changes

- [#456](https://github.com/schema-engine/schema-engine/pull/456) [`2aae56a`](https://github.com/schema-engine/schema-engine/commit/2aae56a0b700e6ce6b24b0e7b289f7ec42385dfb) Thanks [@andeeplus](https://github.com/andeeplus)! - The entries follow the renderer layout shared with forms-radiant: `.`, `/primitives`, `/debugger` and `/debugger.css` mean the same in both, and forms-react adds `/hooks`. Each export has one import path.

    - `FormDebugger` moves from `@schema-engine/forms-react/components/form-debugger` to `@schema-engine/forms-react/debugger`, and its styles from `@schema-engine/forms-react/global.css` to `@schema-engine/forms-react/debugger.css`. `global.css` held only the debugger's styles, so nothing else needs loading. The `style` field of the package is removed with it.
    - `ViewProvider` moves from `@schema-engine/forms-react/contexts`, which is removed, to `@schema-engine/forms-react/primitives`.
    - `FormEngineContext`, `FormEngineContextValue` and `createFormEngineContextValue` are no longer exported: read the engine with `useFormEngine` or `useOptionalFormEngine` from `@schema-engine/forms-react/hooks`.
    - `@schema-engine/forms-react/hooks` no longer re-exports what `@schema-engine/forms` declares, the names `@schema-engine/forms-react/contexts` re-exported come from `@schema-engine/forms/recipes`, and `SubmissionState` and `ViewContextValue`, which renamed two of those, are gone:

    | Before (from `@schema-engine/forms-react/hooks`)                                                                                   | After                                                      |
    | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
    | `FORM_ROOT`                                                                                                                        | `FORM_ROOT` from `@schema-engine/forms/state-container`    |
    | `FieldArrayValue`, `FormIssueFormatter`, `FormStateError`, `FormStateErrorsInput`, `FormStateIssue`, `FormSubmissionIssue` (types) | the same names from `@schema-engine/forms/state-container` |
    | `FormValues`, `FormSubmitHelpers`, `SubmissionStatus` (types)                                                                      | the same names from `@schema-engine/forms`                 |
    | `SubmissionState` (type)                                                                                                           | `FormSubmissionState` from `@schema-engine/forms`          |

    | Before (from `@schema-engine/forms-react/contexts`) | After                                              |
    | --------------------------------------------------- | -------------------------------------------------- |
    | `ViewContextValue` (type)                           | `ViewModel` from `@schema-engine/forms/recipes`    |
    | `ViewNavigation`, `ViewStep` (types)                | the same names from `@schema-engine/forms/recipes` |

    A copied shadcn `form-submission-alert.tsx` imports `FORM_ROOT` from `@schema-engine/forms/state-container`: run `shadcn add` for the item again, or change the import by hand.

    ```diff
    - import { FormDebugger } from '@schema-engine/forms-react/components/form-debugger';
    - import '@schema-engine/forms-react/global.css';
    + import { FormDebugger } from '@schema-engine/forms-react/debugger';
    + import '@schema-engine/forms-react/debugger.css';
    - import { ViewProvider } from '@schema-engine/forms-react/contexts';
    + import { ViewProvider } from '@schema-engine/forms-react/primitives';
    - import { FORM_ROOT, type FieldArrayValue, type SubmissionState } from '@schema-engine/forms-react/hooks';
    + import { FORM_ROOT, type FieldArrayValue } from '@schema-engine/forms/state-container';
    + import type { FormSubmissionState } from '@schema-engine/forms';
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

- [#455](https://github.com/schema-engine/schema-engine/pull/455) [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077) Thanks [@andeeplus](https://github.com/andeeplus)! - The published packages resolve under `node16` and `nodenext` module resolution, and declare what they are.

    - The declaration files write their relative imports with an extension (`./types.js`), so a consumer on `node16` or `nodenext` finds the exports of `@schema-engine/actions`, `forms`, `forms-react`, `layout` and `forms-radiant`, where the entry resolved to no exports. `@schema-engine/forms-radiant` no longer writes `export * from './recipes/index.d.ts'`, which was an error (TS2846) for a project with `skipLibCheck: false`.
    - Upgrade every Schema Engine package you use to 0.6 together: the six share one version, and a 0.6 package does not work with a 0.5 one.
    - `@schema-engine/actions` has an `exports` map (`.` and `./package.json`) with only the `import` condition, as the other packages had in 0.5, so `require('@schema-engine/actions')` throws `ERR_PACKAGE_PATH_NOT_EXPORTED`. The packages are ESM: from CommonJS, load them with `import()`. `@schema-engine/registry` exports `./package.json`.
    - No package declares an `engines` field. 0.5 declared `node: ^24.22.0 || >=26.0.0`.
    - `@schema-engine/forms-radiant` no longer lists `@schema-engine/actions` as a dependency, which nothing imported.

- Updated dependencies [[`736ca5c`](https://github.com/schema-engine/schema-engine/commit/736ca5c807abc57d1dc362fa0997dbd306bb49f2), [`1f80c6b`](https://github.com/schema-engine/schema-engine/commit/1f80c6b001fcdbf0b6b038e799bea6aceba62844), [`7d5319a`](https://github.com/schema-engine/schema-engine/commit/7d5319a367314501965b5813ec37b12ecb9cad11), [`b75f9bb`](https://github.com/schema-engine/schema-engine/commit/b75f9bb5b6e158a846773c394660450e00fa26ca), [`42aa01a`](https://github.com/schema-engine/schema-engine/commit/42aa01a3e0703b75144f871cbe3e0c113612ee6d), [`d19f372`](https://github.com/schema-engine/schema-engine/commit/d19f372888cbde7ea812583a2d51c9d78762ec85), [`bacef31`](https://github.com/schema-engine/schema-engine/commit/bacef3173f05807b5fed658655d401558450d04c), [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077), [`5714552`](https://github.com/schema-engine/schema-engine/commit/5714552399a90f1f31ec74df5cbb30c2e83a0892)]:
    - @schema-engine/forms@0.6.0
    - @schema-engine/layout@0.6.0

## 0.5.3

### Patch Changes

- [#422](https://github.com/schema-engine/schema-engine/pull/422) [`bd9ad38`](https://github.com/schema-engine/schema-engine/commit/bd9ad38ce401866f163b102c131ecd2ff9e19538) Thanks [@andeeplus](https://github.com/andeeplus)! - Breaking rename shipped as a patch, because `useFormInstanceActions` was released in 0.5.0: `useFormInstanceActions` is now `useFormWizard`, with no alias, and it returns `FormWizard` from `@schema-engine/forms`. The `FormInstanceContextValue` type of `@schema-engine/forms-react/hooks` is removed; use `FormWizard`.

- [#429](https://github.com/schema-engine/schema-engine/pull/429) [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75) Thanks [@andeeplus](https://github.com/andeeplus)! - The slot schemas of a recipe spec can be any Standard Schema that validates synchronously: Zod Mini, Valibot or one you write with `standardSchema`. `defineProtocolRecipeSpec` and `defineRecipeSpec` build the view schema themselves, so a spec no longer needs `zod/mini`. A recipe registration carries the slot schemas as `slotSchemas`, and `createRecipeRegistry` (so `createFormEngine`) throws when they do not list exactly the recipe's `slots`, or one is not a Standard Schema. `bindRecipe`, `readSlotConfig`, `getSlotConfig`, `defineFormRecipe`, `defineRecipe` (React and Radiant), `useViewConfig` and `RadiantRecipePayload` take any Standard Schema instead of a Zod one. Specs with Zod Mini slot schemas need no change: the same call gives the same types for `view`, `slotDefaults` and `getSlotConfig`, and the same JSON Schema. In the JSON Schema export, a Zod slot is exported in full, a slot that provides Standard JSON Schema (`~standard.jsonSchema`) is exported as what it returns, and any other slot (Valibot, or a hand-written one without `jsonSchema`) is listed as an open object (`additionalProperties: {}`) with the `appearance` values the recipe declares for it. `@schema-engine/forms-react` and `@schema-engine/forms-radiant` now depend on `@standard-schema/spec` for these types.

    Breaking, and shipped as a patch while the packages have no users outside this repository:

    - `spec.schema` and `recipe.schema` are no longer Zod schemas, so `.parse`, `.safeParse`, `.shape` and passing them to `z.toJSONSchema`, `z.extend` or `z.safeExtend` fail. Validate with `safeParseStandardSchema(spec.schema, view)` from `@schema-engine/registry` (or `safeParseNode`), get a JSON Schema from the forms engine (`describeRecipe`, `generateJSONSchemaCollection`), and compose from `spec.slotSchemas`.
    - `RecipeViewSchema<TType, TSlots>` is now a `StandardSchemaV1<Input, Output>`, not a `ZodMiniObject`. Read its types with `StandardSchemaV1.InferInput` and `InferOutput`.
    - `appearanceAxes` on a slot whose schema input has no `appearance` key is a compile error, for every slot schema and not only strict Zod objects. A non-strict `z.object` slot without an `appearance` key used to pass, because it dropped the key instead of rejecting it; it now fails to compile. The runtime check that probed the schema for the key is gone, since Standard Schema reports no issue codes to probe with, and `resolveRecipeView` removes `appearance` before the slot schema parses. A spec cast past the types now fails only at compile time. Migration: add `appearance: z.optional(AppearanceConfigSchema)` (or the library's equivalent) to the slot schema, or use a loose object; a hand-written slot states its input type with `standardSchema<TOutput, TInput>`.
    - Messages changed. A key the recipe does not declare is an issue at that key (`Recipe 'x' does not accept view key 'y'. Allowed: ...`) and not an `unrecognized_keys` issue at the view. A bad `slotDefaults` entry reads `slotDefaults.<slot> is invalid: <path>: <message>`, with the message of the slot library and the offending key in the path (an unknown key a library reports on the object, as Zod does, is named at the key).

- [#425](https://github.com/schema-engine/schema-engine/pull/425) [`2b3ae61`](https://github.com/schema-engine/schema-engine/commit/2b3ae61d13c8a8dfaead4d3fef1d74e2566c2011) Thanks [@andeeplus](https://github.com/andeeplus)! - Under a layout theme with `grid: { query: 'container' }`, both renderers wrap each grid (a step's, and the inner grid of each fieldset and array row) in an element with the `se-grid-container` class, so the breakpoints follow the width of the grid's wrapper and a nested grid follows its own. A theme that queries the window renders the markup it always did. `ChildGrid`, exported from `@schema-engine/forms-react/primitives` and `@schema-engine/forms-radiant/primitives`, lays out the children of a container element you write: it renders the grid and, under a container theme, its wrapper. `useChildGridProps` (forms-react) and `mergeChildrenGridHost` (forms-radiant) are removed from the public API: use `ChildGrid`, which renders the same grid and, under a container theme, the wrapper its breakpoints need (a breaking removal shipped as a patch, like the `useFormWizard` rename). The shadcn registry's fieldset and array rows use `ChildGrid`. The Radiant stylesheet drops a `form.rui-form:has(> .se-form-elements)` rule that no markup matched.

- [#426](https://github.com/schema-engine/schema-engine/pull/426) [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375) Thanks [@andeeplus](https://github.com/andeeplus)! - A fieldset with `grid: { subgrid: true }` lays its fields on the column tracks and gap of the grid it sits in, so they line up with the fields around it. `ChildGrid` takes either `elements` or `subgrid` (passing both is a type error) for a container you write: with `subgrid` it renders the grid with the `se-subgrid` class, no inline track variables and, in container mode, no `se-grid-container` wrapper. A `ChildGrid` without it, and a step's grid, count the widths of the children of a subgrid element among their own. In both renderers a subgrid fieldset is a `div` with `role="group"` labelled by its legend, instead of a `<fieldset>`, because Chromium cannot make a fieldset a subgrid; the shadcn registry adds a `FieldLegend` primitive for it. The Radiant one keeps the fieldset's border and padding, so its legend is a heading row rather than a gap in the border, and the first and last columns are inset by that border and padding. A subgrid fieldset behind a constraint puts the class on the constraint host too. Forms without `subgrid` render the markup they did.
- Updated dependencies [[`5220973`](https://github.com/schema-engine/schema-engine/commit/5220973b4ef4a1c766deae90754448d0354f7c3c), [`bd9ad38`](https://github.com/schema-engine/schema-engine/commit/bd9ad38ce401866f163b102c131ecd2ff9e19538), [`8c6eb8b`](https://github.com/schema-engine/schema-engine/commit/8c6eb8b24e431faed08eaa31d815e364557a310b), [`73787a2`](https://github.com/schema-engine/schema-engine/commit/73787a276e113037ad03122a90ef880ef936d0e4), [`81147d5`](https://github.com/schema-engine/schema-engine/commit/81147d5b685f74ea6aecff1ec9cc803808ec284f), [`5311534`](https://github.com/schema-engine/schema-engine/commit/5311534a1d22902fa95174e455bbcafa0f38eda2), [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375), [`61750ae`](https://github.com/schema-engine/schema-engine/commit/61750ae1c1739331d93590d4b745cff7847fdbcc), [`81147d5`](https://github.com/schema-engine/schema-engine/commit/81147d5b685f74ea6aecff1ec9cc803808ec284f), [`a2a2fc7`](https://github.com/schema-engine/schema-engine/commit/a2a2fc7360c46c2b25c78ed259173434a5ea8ccf), [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375), [`ea85297`](https://github.com/schema-engine/schema-engine/commit/ea85297cf18cb1c4d267d57d0637c29a0eedde30), [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75)]:
    - @schema-engine/forms@0.5.3
    - @schema-engine/layout@0.5.2

## 0.5.2

### Patch Changes

- Updated dependencies []:
    - @schema-engine/forms@0.5.2

## 0.5.1

### Patch Changes

- [#396](https://github.com/schema-engine/schema-engine/pull/396) [`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39) Thanks [@andeeplus](https://github.com/andeeplus)! - Drop the `typescript` peer dependency. JavaScript projects no longer install TypeScript with Schema Engine, and TypeScript 6 and later no longer warn.
- Updated dependencies [[`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39), [`31caacb`](https://github.com/schema-engine/schema-engine/commit/31caacb15911743031a4fd79ba5453a2003d9927), [`174a427`](https://github.com/schema-engine/schema-engine/commit/174a42755c3295a34d3e7a2c35c2be6616158433)]:
    - @schema-engine/layout@0.5.1
    - @schema-engine/forms@0.5.1
