# @schema-engine/forms-radiant

## 0.8.0

### Minor Changes

- [#604](https://github.com/schema-engine/schema-engine/pull/604) [`075f877`](https://github.com/schema-engine/schema-engine/commit/075f8772284b54e9f8f25b2f34c5738859c7dcdc) Thanks [@andeeplus](https://github.com/andeeplus)! - - The header slot (`StepHeaderConfigSchema`) takes `showTitle`, default `true`, and the exported JSON Schema lists it. With `view.header.showTitle: false` the title stays in the page as the heading, visually hidden, so a screen reader still names the form or step by it; the description and the step counter are unchanged.
    - When the hidden title is all a header shows (no description, no counter), the whole header is visually hidden and the shell leaves no empty band: the card's header section, the hero's header margin and the gap of a stack, sidebar or split screen drop out.
    - Forms Radiant hides it with its `se-visually-hidden` class. The shadcn registry's `step-header` hides it with Tailwind's `sr-only`, and its `card-shell.css` and `hero-shell.css` collapse the header wrapper; copy `step-header` and the recipe styles again (`shadcn add`) to pick up `showTitle`.

- [#598](https://github.com/schema-engine/schema-engine/pull/598) [`f5f7019`](https://github.com/schema-engine/schema-engine/commit/f5f70191eb66ed392d0190751081fa915886d50e) Thanks [@andeeplus](https://github.com/andeeplus)! - The objects an element config holds refuse a key they do not declare, as the element itself does since `BaseFieldSchema` became strict: a choice option (`ChoiceOptionSchema`) and a constraint report it as `forms/unknown-element-key` (`{ type, key }`) at that key, and so does the element's `grid`, which reported Zod's `unrecognized_keys` before. A step's constraints share the constraint schema and refuse an unknown key with Zod's `unrecognized_keys`. The exported JSON Schema of an option and a constraint says `additionalProperties: false`.

    Breaking: a config with such a key no longer validates; remove or rename the key. Before, `{ "value": "a", "label": "A", "lable": "A" }` in `options` and `{ "field": "plan", "operator": "in", "value": ["pro"], "values": ["team"], "$type": "show" }` in `constraints` parsed, and the extra key was dropped. After, `validateForm` refuses each at `options.0.lable` and `constraints.0.values`.

    Forms Radiant honours `readOnly` on its text controls and slider: the text controls of `input`, `textarea`, `number`, `masked-input` and `input-otp` are read-only (a read-only code also ignores a paste), and a `slider` ignores changes while its thumbs stay focusable (`aria-readonly`), where before the key did nothing. Its other controls honour it too: see the read-only changeset of `forms-react` and `forms-radiant`. Breaking: its `se-input-otp` host names the characters a slot takes `allowedCharacters`, as the element config does, in place of `pattern`, so markup that set `pattern` on it sets `allowedCharacters`.

    The shadcn registry's `input-otp` block reads `allowedCharacters`, as its README documents: `numeric` (the default) takes digits only and asks for a numeric keyboard, `alphanumeric` takes letters and digits. Before, it took any character whatever the config said; copy the block again to get the fix.

- [#607](https://github.com/schema-engine/schema-engine/pull/607) [`ae402f8`](https://github.com/schema-engine/schema-engine/commit/ae402f83155864fcd237a6b809252f35bd0d2e53) Thanks [@andeeplus](https://github.com/andeeplus)! - A new config no longer clears what the user typed. When `FormRenderer` (React or Radiant) receives a new config or engine while the form is in use, as in a live editor or builder, the new form keeps each value the user changed wherever the new config still has a field at the same path with the same `$type`. A list keeps its rows, and their ids, by the same rule. A removed field is dropped. A new field, a field whose `$type` changed and a field the user never changed start from their defaults, so an edited `defaultValue` shows. A kept value the new field cannot hold, such as a select option that is gone, starts from its default too; a value only the new rules refuse is kept, and validation reports it. Dirty is measured against the new defaults, touched marks and errors start empty, and a wizard stays on its current step when the new config still has a step with its id. When the values changed, `onChange` and one `form_change` action, with the changed paths in `changed`, report it.

    Breaking: a new config no longer starts a fresh form. To start one for each config, as before, give the form a new identity: a `key` on `FormRenderer` in React (`<FormRenderer key={config.id} ... />`), a new `se-form-renderer` element in Radiant.

    `createFormRuntime` takes `previous`, the runtime the new one replaces, which is how both renderers do it. In Radiant, new `defaultValues` still start a fresh form.

- [#549](https://github.com/schema-engine/schema-engine/pull/549) [`fcf3685`](https://github.com/schema-engine/schema-engine/commit/fcf3685332738c79aceb684f7540505646dca7a4) Thanks [@andeeplus](https://github.com/andeeplus)! - The submission alert's `autoDismiss` hides only a success alert, as the shadcn registry block does. A submitting or error alert now stays until the next submission instead of hiding after `autoDismiss` milliseconds.

- [#544](https://github.com/schema-engine/schema-engine/pull/544) [`535b665`](https://github.com/schema-engine/schema-engine/commit/535b6658cb1e55f3bc67ed40f215bef07447adfe) Thanks [@andeeplus](https://github.com/andeeplus)! - Radiant fields report one focus and one blur per visit to the form state container, so `field_focus` and `field_commit` actions, blur validation and `touched` follow what the user does. `rui-form` sends `focus(path, { source })` and `blur(path)` to the container connected to it, with `source: 'program'` for the focus the form moves itself (`focusField`, the first invalid field after a failed submit). A move between the controls of a field, into a popup it owns (a portaled select or combobox list), a press of a label whose control takes focus back or a window focus loss is no leave. A label that is bound to no focusable control is a leave when it is pressed in the field, as the select's, the one-time code's and the drop zone's are today ([#536](https://github.com/schema-engine/schema-engine/issues/536)). The drop zone now focuses its file input when its surface is pressed, so a pointer user enters the field: before, the surface took focus nowhere and a drop zone reported no visit to a pointer user.

    Breaking: this needs `@ecopages/radiant-ui` 0.8.3 or later, which reports the visits; the peer range is now `>=0.8.3`. An app that pins 0.8.2 upgrades it.

    Before:

    ```json
    { "dependencies": { "@ecopages/radiant-ui": "0.8.2" } }
    ```

    After:

    ```json
    { "dependencies": { "@ecopages/radiant-ui": "0.8.3" } }
    ```

- [#623](https://github.com/schema-engine/schema-engine/pull/623) [`cdf81c7`](https://github.com/schema-engine/schema-engine/commit/cdf81c7484936b1b8f896bf24cbb8b9d78424466) Thanks [@andeeplus](https://github.com/andeeplus)! - `readOnly` on an element config now keeps the value from the user on every default element, in both renderers: the field stays focusable, in the tab order, submitted and validated, as `disabled` does not, and code still writes the value (a default, `setValue`, a reset). Before, only the text controls (and the Radiant slider) honoured it: a read-only `select`, `radio`, `checkbox`, `switch`, `slider`, `combobox`, `checkbox-group` or `drop-zone` still took the user's pick.

    Forms React: `useFormField` adds `aria-readonly: true` to `fieldProps` when the config is `readOnly`, and a controlled field's `onChange` ignores every write, so any controlled widget, the registry's and your own, keeps its value. The registry's select still opens its list and a pick changes nothing.

    The shadcn registry adds what a control needs beyond that. The number fields pass `readOnly` to Base UI (`readOnly`) or React Aria (`isReadOnly`); the checkbox group marks each checkbox; the Radix combobox stays closed and marks its trigger `aria-readonly`; the date and date range pickers keep the calendar closed; the phone input keeps its country list closed; the drop zone opens no file chooser and takes no drop; and the React Aria checkbox, switch, radio group, checkbox group and combobox take `isReadOnly`. Re-run `shadcn add` for the items you installed to get these: `schema-engine-form-checkbox-group` (and `-radix`, `-aria`), `schema-engine-form-number-field-primitive`, `schema-engine-form-date-picker-primitive`, `schema-engine-form-dropzone-primitive` and `schema-engine-form-phone-primitive` (each with `-radix` and `-aria`), `schema-engine-form-combobox-primitive-radix`, and `schema-engine-form-checkbox-aria`, `schema-engine-form-switch-aria`, `schema-engine-form-radio-aria` and `schema-engine-form-combobox-aria`. The other copied widgets need no update: the ignored `onChange` comes from `useFormField`.

    Forms Radiant: the field (`se-field`, and `FormField`, which takes `readOnly`; `FieldGroup` passes the config's) cancels a press on a checkbox, radio or file input, a radio group's arrow keys and every text edit, and puts the form's value back into a control that changed another way (a pick in a select or combobox, a dropped file) before the form hears it. It marks `aria-readonly` on the control's ARIA target when its role takes it (the select trigger, the combobox input, the radio group, the slider thumb) and on every checkbox and switch, once it runs in the browser. The field carries the config's `readOnly` as `data-se-read-only`, so `read-only` joins the renderer attribute names an appearance axis cannot take (`RENDERER_DATA_ATTRIBUTES`).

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

- [#603](https://github.com/schema-engine/schema-engine/pull/603) [`46429a3`](https://github.com/schema-engine/schema-engine/commit/46429a328a54443f5403b3b4ed6fa0eac8a0bf73) Thanks [@andeeplus](https://github.com/andeeplus)! - Add `themeStyle` to `FormRenderer` in both renderers, `true` by default. `themeStyle={false}` renders no inline `<style data-se-theme-css>` for the form, for a page that ships `engine.getLayout().css` itself, as a file or a `<style>` of its own after its `@layer` order statement: for example under a Content Security Policy without `'unsafe-inline'` styles, or one that allows only a `<style>` with its nonce. Otherwise each form renders its own copy, as before. In React, switching the prop keeps the form's state.

- [#575](https://github.com/schema-engine/schema-engine/pull/575) [`5ea8053`](https://github.com/schema-engine/schema-engine/commit/5ea80537226be1010b9caad8cfe68e3670641e18) Thanks [@andeeplus](https://github.com/andeeplus)! - `FormRenderer` and `FormProvider` (React) and `FormRenderer` (Radiant) take a `snapshot`, the values and row ids of a container that rendered the form elsewhere (`toHydration(container.getServerSnapshot())`), and start the form from it. A server can render a form again with what a visitor typed, rows they added included, and the client hydrates the same values and row ids; `defaultValues` stay what `reset` restores. In both, only the first form starts from the snapshot, the hydration of one server render: a new config or engine starts from the form it replaces and keeps what the user changed, as any config change does. In Radiant a form rendered only on the client starts from its `snapshot` too, and `se-form-instance` uses a `hydration` it is given for its first form whether or not the server rendered it.

- [#568](https://github.com/schema-engine/schema-engine/pull/568) [`a40eed8`](https://github.com/schema-engine/schema-engine/commit/a40eed8877e4603f6f491dd3026ea278db90dff8) Thanks [@andeeplus](https://github.com/andeeplus)! - Put the layout theme sheet in a cascade layer, so your own rules on a grid item win. The sheet a renderer injects at runtime was unlayered, and unlayered styles beat every layered one: a field whose class in `@layer components` made it a flex column became `display: block`, and a button you spanned with `grid-column: 1 / -1` took one track of a 12-column grid. Only the custom property `--se-item-display-mode` could change the `display`.

    `theme.css` now sits in one `schema-engine` layer, wrapped as `@layer schema-engine { ... }` with no order statement of its own, so a rule of yours wins when it is unlayered or in a layer you list after `schema-engine`. Both renderers render the sheet with each form, after your stylesheets, so a host with layers of its own names the layer in its order statement, before any stylesheet: after its reset layer and before its components.

    ```css
    @layer theme, base, schema-engine, components, utilities;
    @import 'tailwindcss';
    ```

    `createLayoutTheme({ layer })` names another layer; a nested name such as `components.schema-engine` needs no order statement. A name that is not a cascade layer name throws, and a name other than `schema-engine` is part of the theme id.

    The sheet sets no `display` on an item any more. `hidden` in `grid.responsive` is a class now, not a custom property: `gridElement` gives the item `se-grid-hide-<slot>` for each width its `hidden` resolves to `true` at, and the sheet sets `display: none !important` in that width range only, so a `display` of yours cannot show a hidden item and a shown item keeps its own `display`. In a theme that queries the container, the ranges are container queries, so `hidden` applies only inside the `se-grid-container` wrapper the renderers add; a hand-built grid without it hides no item. A child of a grid that is not an item takes the grid's default column, so in a grid of named widths it spans the row, as an item with no `width` does; in a grid with a column count it takes the next track, as before.

    Forms Radiant: the rules `index.css` gives the renderer's own elements (field hosts, fieldsets, array rows, the drop zone and the masked and OTP inputs) sit in a `schema-engine` layer, whatever `layer` the theme names, so keep `schema-engine` in your order statement; the rules that adjust Radiant UI's own components stay unlayered. The step grid no longer sets `align-items` and `align-content`, and the fieldset no longer sets its block margins or column gap, so the grid config of a step and of a fieldset applies. Forms React: the theme sheet is a `<style>` rendered just before each form, as Radiant renders one with each form, instead of one stylesheet hoisted to the head. React puts a hoisted stylesheet at the start of the head, which named the theme's layer before your order statement and put it below your reset. `useFieldClassName()` now includes the classes that hide a field where its `grid` sets `hidden`, so the registry's `FieldGroupRoot` keeps hiding it.

    Breaking:

    - With cascade layers of your own, add `schema-engine` to your `@layer` order statement, as above. Without it, the layer is created when the sheet arrives, after the layers you declared before, and the theme's rules beat those layers. Name it in every `@layer` order statement you ship, not only the main one: the templates or starters a generator writes and a stylesheet built on its own, such as an embed's, included. A statement that loads before yours, or is the only one on a page (an embed's), and leaves `schema-engine` out puts the layer after every layer it lists. That fails silently: nothing throws or warns, and the only sign is a theme rule (a grid's `display`, an item's `grid-column` or margin) beating your class.
    - `--se-item-display-mode` is gone: give the item its `display` with a class.
    - `getGridItemVariables` no longer writes `--se-item-display` and its per-breakpoint variants. A host that wrote its own classes beside them takes the item's classes from `gridElement(theme, 'item', { grid })`. A React widget that builds its own host on `containerStyles` adds `useFieldClassName()` to the host's classes, as `FieldGroupRoot` does.
    - Rules of yours that lost to the sheet before now apply. A class that sets `display`, `grid-column`, `margin` or `justify-self` on an item (yours, or one a component library gives it) overrides what the item's `grid` config sets, so check the classes your fields and buttons carry. A UA margin is still reset by the item's zero block margins.

### Patch Changes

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

- [#622](https://github.com/schema-engine/schema-engine/pull/622) [`78defed`](https://github.com/schema-engine/schema-engine/commit/78defed2201c07acd9b4a8357ab4df934b0f0cbb) Thanks [@andeeplus](https://github.com/andeeplus)! - A multi-step form with no `view` now shows one step at a time in React and Radiant, as its runtime walks it. A form gets no view when the default wizard recipe (`bare-controls`) is not registered, and `validateForm` warns. The renderers painted every step on one page, while the runtime treated the form as a wizard: submit on the first step acted as Next for a step the user could not see, and triggers ran only that step's actions. Now only the current step is painted, and submit, or Enter in a field, moves to the next one. A single-step form, and a form whose view is a single-step or wizard recipe, render as before.

    `isOnePage(recipe)` of `@schema-engine/forms` holds the rule: only a single-step recipe puts every step on one page. `getRenderableSteps` and the runtime both use it, and a custom renderer that decides which steps to show can call it too.

- [#538](https://github.com/schema-engine/schema-engine/pull/538) [`70aaa7e`](https://github.com/schema-engine/schema-engine/commit/70aaa7e19b14c1fe0b2e306562f430b910abc01d) Thanks [@andeeplus](https://github.com/andeeplus)! - A Forms Radiant form rendered on the server no longer shows a default that the browser then drops: a field's `defaultValue` naming a disabled option, a `defaultValues` entry the field refuses, or such a child default in the `minItems` rows seeded for it, which now render empty. The server render and its hydration payload start from the same checked values as the form runtime. `@schema-engine/forms` exports `collectStartValues(engine, config, defaults)`, the values `createFormRuntime` starts its container with, for a renderer that renders a form before its runtime exists. The same `defaultValues` object (or none) checked again for the same config is not reported again, so a form rendered only in the browser warns once.

- [#627](https://github.com/schema-engine/schema-engine/pull/627) [`715ca36`](https://github.com/schema-engine/schema-engine/commit/715ca36dbf6cc09eac1193bf3680654cf0e6bf4b) Thanks [@andeeplus](https://github.com/andeeplus)! - A Forms Radiant form rendered on the server now shows the state the browser starts from in more places. A field inside a group or a nested list renders its start value (a `defaultValues` entry, a snapshot value, or no value when its default is refused), not its own `defaultValue`. A list the start values leave out renders no rows from its own `defaultValue`, and a row added to it later does not show them either. A step whose constraints skip it at the start is hidden in the markup, and the step header, progress and step counter count only the steps that are not skipped, so a single-step view no longer changes its header when it hydrates. A row added in the browser renders the value it was created with, so a number default off the `step` grid (`1.5` with `step: 1`) no longer fails validation on an untouched form. A step header whose only content is a description it does not show renders nothing instead of an empty, visually hidden header.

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

- [#631](https://github.com/schema-engine/schema-engine/pull/631) [`2e06dc1`](https://github.com/schema-engine/schema-engine/commit/2e06dc1e23d838e406f784baee28c03b5080bfd2) Thanks [@andeeplus](https://github.com/andeeplus)! - A `masked-input` `definitions` source is read as a Unicode-mode regular expression (the `u` flag), as the built-in `a` slot is, by the config check, the value check (`fitsMask`), the Radiant widget and the shadcn registry's masked input. `{ "A": "\\p{Lu}" }` now takes `Ä` and refuses `a`, `1` and `-`, so `Ä-12` for the mask `A-00` passes in the browser and in a strict submit, where before it was refused as `valueMismatch`. Copy `mask-format.ts` again to get the fix in the registry's widget. A `RegExp` passed to the registry's `MaskedInput` keeps its own flags.

    Breaking: a source that compiles only without the `u` flag, such as `\-` outside a class or `\_`, now fails `validateForm` with `forms/mask-definition` (reason `not-regex`) on its key, instead of reaching a widget. To migrate, write the definition as a Unicode-mode regular expression: drop the needless escape (`-` for `\-`), or put the character in a class (`[\-]`).

- [#630](https://github.com/schema-engine/schema-engine/pull/630) [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00) Thanks [@andeeplus](https://github.com/andeeplus)! - Every package ships its `CHANGELOG.md`, so the breaking changes of a version can be read in `node_modules` and on the npm page.
- Updated dependencies [[`0f33b3f`](https://github.com/schema-engine/schema-engine/commit/0f33b3f792b71c06ccbd394edd74522ac35387d1), [`a736e9e`](https://github.com/schema-engine/schema-engine/commit/a736e9ed272a770ac600c4e71b696fd3fbd63363), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`cba9997`](https://github.com/schema-engine/schema-engine/commit/cba9997df77aade300d8d5d55ad921c1c27302d4), [`4d37a60`](https://github.com/schema-engine/schema-engine/commit/4d37a60eea7ca3a596260a92aa0f077c11dc70dc), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`93750c8`](https://github.com/schema-engine/schema-engine/commit/93750c8c28e611c817e9258f82766b287be5a34b), [`f078311`](https://github.com/schema-engine/schema-engine/commit/f078311a1498eccdb9a5666bf851906cee5c3f23), [`539423d`](https://github.com/schema-engine/schema-engine/commit/539423d374dd511653d48e503064d43171d47ef2), [`5a41371`](https://github.com/schema-engine/schema-engine/commit/5a4137158c0ae0a88703f8b45ad41f63ab26edea), [`87fc176`](https://github.com/schema-engine/schema-engine/commit/87fc176b269f2c3f3979547bec7a61ecb1e36871), [`2c016a9`](https://github.com/schema-engine/schema-engine/commit/2c016a9ddb83a8684ade03834db7c244550f27df), [`ed20c36`](https://github.com/schema-engine/schema-engine/commit/ed20c36e05e0d1eb909ab53c03a60efd9a993d8d), [`32a0ba4`](https://github.com/schema-engine/schema-engine/commit/32a0ba4c3b52aea6377d88cb3d272f84695fe671), [`86389f3`](https://github.com/schema-engine/schema-engine/commit/86389f39c0fc22e14530de84af24e805ed9f1828), [`0555505`](https://github.com/schema-engine/schema-engine/commit/0555505f0abe3e7e60522570a05110196e5f6a08), [`8c4ab59`](https://github.com/schema-engine/schema-engine/commit/8c4ab59bb24e8ec05805bfa367e239dbcd647390), [`679d489`](https://github.com/schema-engine/schema-engine/commit/679d48963ea1996c12af0e0ad2f1e23c86d2eaa1), [`98c70a4`](https://github.com/schema-engine/schema-engine/commit/98c70a428aab7803d90a53e425e40240b3b69cd5), [`8292128`](https://github.com/schema-engine/schema-engine/commit/8292128bf2cf08a9be70e960ccc09373557d84d9), [`b8507a3`](https://github.com/schema-engine/schema-engine/commit/b8507a39faf9a25306f484f931e1f04d7d4e0efc), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`d2cce45`](https://github.com/schema-engine/schema-engine/commit/d2cce457b7cf45e64135ee7f282a773500373bec), [`82c66fb`](https://github.com/schema-engine/schema-engine/commit/82c66fb181451921308d9a049e3e7a4073aa416e), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`be50cac`](https://github.com/schema-engine/schema-engine/commit/be50cacedade81b7507b5236c5f72a8d0fece0af), [`e5f0604`](https://github.com/schema-engine/schema-engine/commit/e5f060409e25b98825d954d4fae2f2d4f9f9d55b), [`9f7e782`](https://github.com/schema-engine/schema-engine/commit/9f7e7822c9ed508e37253c688727585adf81f271), [`def4850`](https://github.com/schema-engine/schema-engine/commit/def48507e46e1dd3da380a7c2d6e7e6e96ef670a), [`60f7941`](https://github.com/schema-engine/schema-engine/commit/60f7941a85a4d78b8f2c99e82b736140e0b28b82), [`04d5ed7`](https://github.com/schema-engine/schema-engine/commit/04d5ed77324d25c6b856b8fdce6c9b23cd05fe8e), [`5ba3cb9`](https://github.com/schema-engine/schema-engine/commit/5ba3cb90807951d49918647c3c41f7fb5fc05a22), [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00), [`9b660e0`](https://github.com/schema-engine/schema-engine/commit/9b660e069aa0fd0687f80d8253c46e5c7f3bd23d), [`9e5822b`](https://github.com/schema-engine/schema-engine/commit/9e5822b0a4aa6f2e04d7f135b6fd7cfe7b9ac604), [`9c4402f`](https://github.com/schema-engine/schema-engine/commit/9c4402f7896a87047eec11785b37d3f9f76c2e82), [`9c4402f`](https://github.com/schema-engine/schema-engine/commit/9c4402f7896a87047eec11785b37d3f9f76c2e82), [`f4e302d`](https://github.com/schema-engine/schema-engine/commit/f4e302d11103f067b14a2278215d255f6c490bf5), [`e9da839`](https://github.com/schema-engine/schema-engine/commit/e9da83981d600bcb831b37cdb399d9502cb984a0), [`075f877`](https://github.com/schema-engine/schema-engine/commit/075f8772284b54e9f8f25b2f34c5738859c7dcdc), [`f5f7019`](https://github.com/schema-engine/schema-engine/commit/f5f70191eb66ed392d0190751081fa915886d50e), [`ad78c79`](https://github.com/schema-engine/schema-engine/commit/ad78c79774f10a476074b15ec6979cb26eb92a8b), [`ae402f8`](https://github.com/schema-engine/schema-engine/commit/ae402f83155864fcd237a6b809252f35bd0d2e53), [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3), [`0945dd1`](https://github.com/schema-engine/schema-engine/commit/0945dd17ceb7b54cbb4f5b9429d8ac813b5c2346), [`78defed`](https://github.com/schema-engine/schema-engine/commit/78defed2201c07acd9b4a8357ab4df934b0f0cbb), [`cbfb83a`](https://github.com/schema-engine/schema-engine/commit/cbfb83ab425d38602d150f95eff91a98b1f9bb33), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`70aaa7e`](https://github.com/schema-engine/schema-engine/commit/70aaa7e19b14c1fe0b2e306562f430b910abc01d), [`cdf81c7`](https://github.com/schema-engine/schema-engine/commit/cdf81c7484936b1b8f896bf24cbb8b9d78424466), [`088b5b2`](https://github.com/schema-engine/schema-engine/commit/088b5b29ca8c28295b4c5dbfdc1a3c6b55869e69), [`a8ea338`](https://github.com/schema-engine/schema-engine/commit/a8ea338904a5e6d8914c645eb1542b989caa91e0), [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3), [`61ed704`](https://github.com/schema-engine/schema-engine/commit/61ed704f9e04cac85e8e2869d8eeffd0b184f164), [`a6ad9c5`](https://github.com/schema-engine/schema-engine/commit/a6ad9c51686c045e9f6c31978c7e16c3d11e4461), [`4e98530`](https://github.com/schema-engine/schema-engine/commit/4e98530647551db5728b507e740a277ed8e354a9), [`7cfd1a7`](https://github.com/schema-engine/schema-engine/commit/7cfd1a7dc2590c4982e733e0c81bcf87f4a187ff), [`59acf52`](https://github.com/schema-engine/schema-engine/commit/59acf5242217eabba089918b91b6b6316e17a85c), [`84464fe`](https://github.com/schema-engine/schema-engine/commit/84464feac6da66a2cd016a1d1576eb08666c7aef), [`54a861c`](https://github.com/schema-engine/schema-engine/commit/54a861c0acd4ab018bd7274eab5ae2971b488d1f), [`5c1893d`](https://github.com/schema-engine/schema-engine/commit/5c1893d98a0f0a68802909fb3debd77f37137b9f), [`f4ecb29`](https://github.com/schema-engine/schema-engine/commit/f4ecb290eab7e2f3539a1f53b968513556b51457), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`541bab4`](https://github.com/schema-engine/schema-engine/commit/541bab46a3f0e093f6fb32b506365c305bb34497), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`a2cb14c`](https://github.com/schema-engine/schema-engine/commit/a2cb14c3de1a73dfc9ecbc155d74e2692c5e2d22), [`9190f08`](https://github.com/schema-engine/schema-engine/commit/9190f0836360e5252864d9c0ec0b91494f92d9f9), [`50dd60f`](https://github.com/schema-engine/schema-engine/commit/50dd60f7f52b27b03b3ad0be287aa42b82767e0f), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`5c060ce`](https://github.com/schema-engine/schema-engine/commit/5c060ce3be377fe7d58264e548782e61afc8dfb2), [`855fcb1`](https://github.com/schema-engine/schema-engine/commit/855fcb160d08d24870da11352f0a4b1086046cd7), [`238fc58`](https://github.com/schema-engine/schema-engine/commit/238fc58b637e9e535bf8c9c3f90f3def12865f45), [`cbe6f84`](https://github.com/schema-engine/schema-engine/commit/cbe6f840417653ad2a3ac42652a0ab64f2fb2756), [`9316fa7`](https://github.com/schema-engine/schema-engine/commit/9316fa7d88a1f6a3b2135eed5c83053f5aa9a810), [`e0b16b3`](https://github.com/schema-engine/schema-engine/commit/e0b16b38d4b3b16e321bea519b748d5249b0f4d6), [`ffb1b58`](https://github.com/schema-engine/schema-engine/commit/ffb1b58f8753e26c94be8aa4004080d42de43288), [`d2a4966`](https://github.com/schema-engine/schema-engine/commit/d2a49667ba1aa9008743c58e483158764950efca), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`ab0386d`](https://github.com/schema-engine/schema-engine/commit/ab0386d62c5ff5630cd6626c88913e016628ddbc), [`10c9d51`](https://github.com/schema-engine/schema-engine/commit/10c9d51a15a1639966a083fb4f0ce37a976d3c68), [`87087fc`](https://github.com/schema-engine/schema-engine/commit/87087fc0f66518e44becee4ad719cb04e3a8d245), [`a40eed8`](https://github.com/schema-engine/schema-engine/commit/a40eed8877e4603f6f491dd3026ea278db90dff8), [`1d102fb`](https://github.com/schema-engine/schema-engine/commit/1d102fb51db0478a68558ec75080bce38e0f8d51), [`2e06dc1`](https://github.com/schema-engine/schema-engine/commit/2e06dc1e23d838e406f784baee28c03b5080bfd2), [`530a48b`](https://github.com/schema-engine/schema-engine/commit/530a48b7c2ec9147adc330f900637f70d0be898d), [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00), [`50a157d`](https://github.com/schema-engine/schema-engine/commit/50a157dd73944bc17521db47c8ca3ee7eeaa70d2), [`591cf88`](https://github.com/schema-engine/schema-engine/commit/591cf8810d7d901d487b17a6d8c60a0e67a15c80), [`c273a8d`](https://github.com/schema-engine/schema-engine/commit/c273a8d5bfa5430807d01cdbd246edad488cf94e), [`28887ae`](https://github.com/schema-engine/schema-engine/commit/28887ae379e9b8f8b169b4a26c21506279529c8e)]:
    - @schema-engine/forms@0.8.0
    - @schema-engine/layout@0.8.0
    - @schema-engine/registry@0.8.0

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
