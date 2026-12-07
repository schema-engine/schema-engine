# @schema-engine/forms-react

## 0.8.0

### Minor Changes

- [#595](https://github.com/schema-engine/schema-engine/pull/595) [`a736e9e`](https://github.com/schema-engine/schema-engine/commit/a736e9ed272a770ac600c4e71b696fd3fbd63363) Thanks [@andeeplus](https://github.com/andeeplus)! - - An option of `radio`, `checkbox-group`, `select` and `combobox` takes an optional `description`, text about the option read after its label: `ChoiceOptionSchema` gains the key. Before, a `description` on an option was dropped without a word. The value reads only `value` and `disabled`, so it is unchanged.
    - The shadcn registry's `radio` and `checkbox-group` (Base UI, Radix and React Aria) render an option's `description` under its label, linked by `aria-describedby` to that option's control, so the label alone stays its name. `select` and `combobox` render it in the listbox option, and the trigger or input shows the label only. Re-run `shadcn add` to update the copied widgets. Forms Radiant does not render `description` yet.

- [#604](https://github.com/schema-engine/schema-engine/pull/604) [`075f877`](https://github.com/schema-engine/schema-engine/commit/075f8772284b54e9f8f25b2f34c5738859c7dcdc) Thanks [@andeeplus](https://github.com/andeeplus)! - - The header slot (`StepHeaderConfigSchema`) takes `showTitle`, default `true`, and the exported JSON Schema lists it. With `view.header.showTitle: false` the title stays in the page as the heading, visually hidden, so a screen reader still names the form or step by it; the description and the step counter are unchanged.
    - When the hidden title is all a header shows (no description, no counter), the whole header is visually hidden and the shell leaves no empty band: the card's header section, the hero's header margin and the gap of a stack, sidebar or split screen drop out.
    - Forms Radiant hides it with its `se-visually-hidden` class. The shadcn registry's `step-header` hides it with Tailwind's `sr-only`, and its `card-shell.css` and `hero-shell.css` collapse the header wrapper; copy `step-header` and the recipe styles again (`shadcn add`) to pick up `showTitle`.

- [#607](https://github.com/schema-engine/schema-engine/pull/607) [`ae402f8`](https://github.com/schema-engine/schema-engine/commit/ae402f83155864fcd237a6b809252f35bd0d2e53) Thanks [@andeeplus](https://github.com/andeeplus)! - A new config no longer clears what the user typed. When `FormRenderer` (React or Radiant) receives a new config or engine while the form is in use, as in a live editor or builder, the new form keeps each value the user changed wherever the new config still has a field at the same path with the same `$type`. A list keeps its rows, and their ids, by the same rule. A removed field is dropped. A new field, a field whose `$type` changed and a field the user never changed start from their defaults, so an edited `defaultValue` shows. A kept value the new field cannot hold, such as a select option that is gone, starts from its default too; a value only the new rules refuse is kept, and validation reports it. Dirty is measured against the new defaults, touched marks and errors start empty, and a wizard stays on its current step when the new config still has a step with its id. When the values changed, `onChange` and one `form_change` action, with the changed paths in `changed`, report it.

    Breaking: a new config no longer starts a fresh form. To start one for each config, as before, give the form a new identity: a `key` on `FormRenderer` in React (`<FormRenderer key={config.id} ... />`), a new `se-form-renderer` element in Radiant.

    `createFormRuntime` takes `previous`, the runtime the new one replaces, which is how both renderers do it. In Radiant, new `defaultValues` still start a fresh form.

- [#549](https://github.com/schema-engine/schema-engine/pull/549) [`87087fc`](https://github.com/schema-engine/schema-engine/commit/87087fc0f66518e44becee4ad719cb04e3a8d245) Thanks [@andeeplus](https://github.com/andeeplus)! - - The shadcn registry's `FormSubmissionAlert` keeps a success alert until the next submission when `autoDismiss` is unset, as Forms Radiant does. Before, it hid after 5000 ms by default. Set `autoDismiss` (milliseconds) to hide it.
    - The registry's `date` element derives its `date` rule through `derivedRules`, as the built-in elements do, instead of a transform on its schema's `rules`. `DateFieldSchema` is a plain object schema, so `generateFormConfigSchema({ io: 'output' })` no longer throws for an engine that registers it, and `DateFieldConfig` is its inferred type.

    Run `shadcn add` again for the items you installed, `schema-engine-form-submission-alert` and `schema-engine-form-date` (or their `-radix` and `-aria` twins), to pick up both.

- [#574](https://github.com/schema-engine/schema-engine/pull/574) [`c61d2de`](https://github.com/schema-engine/schema-engine/commit/c61d2de6c868feacf7028e992712490485c104ac) Thanks [@andeeplus](https://github.com/andeeplus)! - `useFormField(config, { focus })` moves focus into a field whose root takes none, such as a date picker of segments or a slider whose thumb is the focusable part. Whenever the form moves focus into the field (`setFocus`, a failed submit or step, a new row) it calls `focus(element)` with the element `fieldProps.ref` is on instead of focusing it, and that element then only places the field in document order and needs no focusable wrapper. A focus that `focus` moves before it returns is reported as the program's.

- [#505](https://github.com/schema-engine/schema-engine/pull/505) [`7951f7b`](https://github.com/schema-engine/schema-engine/commit/7951f7bbd627e524716de51bcc83e5e52453644b) Thanks [@andeeplus](https://github.com/andeeplus)! - `useFormField` returns `focusProps` (`{ onFocus, onBlur }`), which reports one focus and one blur per visit to a field, so blur validation, `touched` and the `field_focus` and `field_commit` actions follow the user leaving the field and not focus moving inside it. Spread it once per field, on the element that holds the field's controls (the control itself when there is only one), never nested inside another field's.

    These are no longer a blur: a move between two controls of the field, a move into a popup the field renders in a portal (a select's list, a date picker), a press of the label of one of the field's controls, and a window or tab focus loss (tabbing away and back is one visit). A label bound to no control that takes focus, such as a group's, is still a leave when pressed. A field that unmounts while the user is in it is left, whether or not its widget forwards `fieldProps.ref`; a row that code removes or a reset ends the visit with no blur. The focus the form moves itself (`setFocus`, the first error after a failed submit, a row just added) reaches the actions as `source: 'program'`.

    Before, the shadcn registry widgets wired `onBlur` to inner elements, so a required checkbox group under `validationMode: 'onBlur'` showed "required" as the user tabbed from its first box to its second, a select showed it as its list opened, and the drop zone was never touched. They now spread `focusProps` on the field's root, and `FieldGroup` takes a `focusProps` prop for it. Re-run `shadcn add` to update the copied widgets.

    Breaking: `fieldProps.onBlur` (uncontrolled) and the `onBlur` that `{ controlled: true }` returned are removed, since the handler's place is the field's root and not a control. `focusProps` replaces them: spread it once per field, on the element that holds all of the field's controls. A field of one control takes it on that control; a group of several inputs (radios, checkboxes, the inputs of a range) takes it on the group element, not on each input, or a move from one input to the next is a blur. Spread on one part of the field only, it reports a leave when focus moves to another part; left off, the field reports no visit of its own. To run your own code on a visit, pass `useFormField(config, { onFocus, onBlur })`: each is called once per visit.

    Before:

    ```tsx
    const { defaultValue, fieldProps } = useFormField(config);
    return <input {...fieldProps} defaultValue={fieldText(defaultValue)} />;
    ```

    ```tsx
    const { value, onChange, onBlur } = useFormField(config, { controlled: true });
    return <Rating value={value} onChange={onChange} onBlur={onBlur} />;
    ```

    After:

    ```tsx
    const { defaultValue, fieldProps, focusProps } = useFormField(config);
    return <input {...fieldProps} {...focusProps} defaultValue={fieldText(defaultValue)} />;
    ```

    ```tsx
    const { value, onChange, focusProps } = useFormField(config, { controlled: true });
    return (
    	<div {...focusProps}>
    		<Rating value={value} onChange={onChange} />
    	</div>
    );
    ```

    A group of several inputs, before (each radio took `fieldProps.onBlur`, so tabbing between them was a blur):

    ```tsx
    const { defaultValue, fieldProps } = useFormField(config);
    return (
    	<div role="radiogroup" aria-label={config.label}>
    		{config.options.map(({ value }) => (
    			<input
    				key={value}
    				type="radio"
    				value={value}
    				{...fieldProps}
    				id={`${config.id}-${value}`}
    				defaultChecked={defaultValue === value}
    			/>
    		))}
    	</div>
    );
    ```

    After (one `focusProps` on the group; the radios keep `fieldProps`):

    ```tsx
    const { defaultValue, fieldProps, focusProps } = useFormField(config);
    return (
    	<div role="radiogroup" aria-label={config.label} {...focusProps}>
    		{config.options.map(({ value }) => (
    			<input
    				key={value}
    				type="radio"
    				value={value}
    				{...fieldProps}
    				id={`${config.id}-${value}`}
    				defaultChecked={defaultValue === value}
    			/>
    		))}
    	</div>
    );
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

- [#616](https://github.com/schema-engine/schema-engine/pull/616) [`28887ae`](https://github.com/schema-engine/schema-engine/commit/28887ae379e9b8f8b169b4a26c21506279529c8e) Thanks [@andeeplus](https://github.com/andeeplus)! - - A static element needs no `name`: it holds no value. `BaseStaticSchema` is `BaseFieldSchema` with `name` optional, and `submit` and `submission-alert` extend it, so `{ $type: 'submission-alert' }` validates. Their JSON Schema no longer lists `name` as required, and the element types (`ElementConfig`, `NormalizedElementConfig`) make `name` optional where no engine types the element. An input and a container still require `name`. A static can still take a `name`, such as the submitter name of `submit`.
    - A static element without a name is keyed by its `id` for its `constraints`, under the path of its container. `composeParticipationPath` is that rule, and both renderers use it.
    - `validateForm` refuses an element that has `constraints` but neither a `name` (or only `name: ''`) nor an `id`, with `forms/constraints-without-key` (`{ type }`) at its `constraints`. Breaking: such a config was accepted with its constraints silently ignored, since nothing keyed what they decide; give the element an `id`.
    - Forms React renders an element without a name: before, it threw while it read the element's state. `FormElement` takes a `scopePath`, the path of the enclosing object or row, which `FormElements` passes, so a static without a name follows its constraints as it does in Forms Radiant.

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

- [#626](https://github.com/schema-engine/schema-engine/pull/626) [`c698352`](https://github.com/schema-engine/schema-engine/commit/c69835219e6e2d15e22fa9de615ab5aa60de59b4) Thanks [@andeeplus](https://github.com/andeeplus)! - Fix how a field's visit is reported in a few edge cases:

    - In a form rendered inside a shadow root, the first move into a field from an element of that shadow root that is no field (a button, a link) now enters the field. Before, the field had focus but the form heard no focus. A field the browser focused before React hydrated a form inside a shadow root is now entered when the form mounts.
    - A field that blurs after a row operation by code (`move`, `swap`, `remove`, `insert`) but before React renders the rows again is left at the path its row has now. Before, the row that took its old path was marked touched and the visit stayed open.
    - In a form rendered into an iframe from the parent page (a portal), moving between two controls of one field, or switching to another window or tab, no longer blurs the field.
    - `setFocus` called from a component's mount effect reports the focus with source `'program'`, as it does after mount. Before, it reported `'user'`.
    - A focused field removed in the same render in which another field takes focus (an `autoFocus` control) is left as a removed field: the form checks the value it left with what its control last reported about it, and its `onBlur` is not called, since it is gone.

- [#622](https://github.com/schema-engine/schema-engine/pull/622) [`78defed`](https://github.com/schema-engine/schema-engine/commit/78defed2201c07acd9b4a8357ab4df934b0f0cbb) Thanks [@andeeplus](https://github.com/andeeplus)! - A multi-step form with no `view` now shows one step at a time in React and Radiant, as its runtime walks it. A form gets no view when the default wizard recipe (`bare-controls`) is not registered, and `validateForm` warns. The renderers painted every step on one page, while the runtime treated the form as a wizard: submit on the first step acted as Next for a step the user could not see, and triggers ran only that step's actions. Now only the current step is painted, and submit, or Enter in a field, moves to the next one. A single-step form, and a form whose view is a single-step or wizard recipe, render as before.

    `isOnePage(recipe)` of `@schema-engine/forms` holds the rule: only a single-step recipe puts every step on one page. `getRenderableSteps` and the runtime both use it, and a custom renderer that decides which steps to show can call it too.

- [#573](https://github.com/schema-engine/schema-engine/pull/573) [`fb67699`](https://github.com/schema-engine/schema-engine/commit/fb67699304ec4691926b6eea84c61f9636fce434) Thanks [@andeeplus](https://github.com/andeeplus)! - A controlled field reads its control's native validity on an `onChange` that keeps the value, as an uncontrolled field reads every change. A component that sets its own custom validity while the value stays the same, such as a date whose text is not complete yet, no longer keeps a stale verdict, and the form no longer stays invalid until the user leaves the field.

- [#631](https://github.com/schema-engine/schema-engine/pull/631) [`2e06dc1`](https://github.com/schema-engine/schema-engine/commit/2e06dc1e23d838e406f784baee28c03b5080bfd2) Thanks [@andeeplus](https://github.com/andeeplus)! - A `masked-input` `definitions` source is read as a Unicode-mode regular expression (the `u` flag), as the built-in `a` slot is, by the config check, the value check (`fitsMask`), the Radiant widget and the shadcn registry's masked input. `{ "A": "\\p{Lu}" }` now takes `Ä` and refuses `a`, `1` and `-`, so `Ä-12` for the mask `A-00` passes in the browser and in a strict submit, where before it was refused as `valueMismatch`. Copy `mask-format.ts` again to get the fix in the registry's widget. A `RegExp` passed to the registry's `MaskedInput` keeps its own flags.

    Breaking: a source that compiles only without the `u` flag, such as `\-` outside a class or `\_`, now fails `validateForm` with `forms/mask-definition` (reason `not-regex`) on its key, instead of reaching a widget. To migrate, write the definition as a Unicode-mode regular expression: drop the needless escape (`-` for `\-`), or put the character in a class (`[\-]`).

- [#630](https://github.com/schema-engine/schema-engine/pull/630) [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00) Thanks [@andeeplus](https://github.com/andeeplus)! - Every package ships its `CHANGELOG.md`, so the breaking changes of a version can be read in `node_modules` and on the npm page.

- [#618](https://github.com/schema-engine/schema-engine/pull/618) [`40c103c`](https://github.com/schema-engine/schema-engine/commit/40c103c72b80c63de12081a9b8eec05ec3a39d8d) Thanks [@andeeplus](https://github.com/andeeplus)! - The shadcn registry's masked input no longer renders in a loop when it is required, and an invalid submit keeps its focus and its text. `MaskedInput` now takes `value`, the form's value, and formats a value it did not report itself, so a reset or a value set from code shows without a remount. Copy `masked-input.tsx` and `form-masked-input.tsx` again to get the fix.

- [#593](https://github.com/schema-engine/schema-engine/pull/593) [`3a67609`](https://github.com/schema-engine/schema-engine/commit/3a6760985d703af25a2f3b9f2d6813ecca7dbac3) Thanks [@andeeplus](https://github.com/andeeplus)! - The shadcn registry's React Aria `radio`, `select` and `combobox` write the value the chosen option declares, so an option with a number value submits a number. Before, they wrote the text React Aria holds the option as (`"1"` for `1`), which the element's value declaration refused at submit. The React Aria `combobox` with `multiple` now keeps every chosen option; before, it kept none. Re-run `shadcn add` to update the copied widgets.

- [#597](https://github.com/schema-engine/schema-engine/pull/597) [`880ab51`](https://github.com/schema-engine/schema-engine/commit/880ab517b104f9a55a39e5caa1b7610ad7453687) Thanks [@andeeplus](https://github.com/andeeplus)! - The shadcn registry's Radix `combobox` lists each option by its `label`, and typing a label in its search finds that option. Before, its option list showed the text of each option's `value`, and the search matched only that text. Re-run `shadcn add` to update the copied primitive.
- Updated dependencies [[`0f33b3f`](https://github.com/schema-engine/schema-engine/commit/0f33b3f792b71c06ccbd394edd74522ac35387d1), [`a736e9e`](https://github.com/schema-engine/schema-engine/commit/a736e9ed272a770ac600c4e71b696fd3fbd63363), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`cba9997`](https://github.com/schema-engine/schema-engine/commit/cba9997df77aade300d8d5d55ad921c1c27302d4), [`4d37a60`](https://github.com/schema-engine/schema-engine/commit/4d37a60eea7ca3a596260a92aa0f077c11dc70dc), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`93750c8`](https://github.com/schema-engine/schema-engine/commit/93750c8c28e611c817e9258f82766b287be5a34b), [`f078311`](https://github.com/schema-engine/schema-engine/commit/f078311a1498eccdb9a5666bf851906cee5c3f23), [`539423d`](https://github.com/schema-engine/schema-engine/commit/539423d374dd511653d48e503064d43171d47ef2), [`5a41371`](https://github.com/schema-engine/schema-engine/commit/5a4137158c0ae0a88703f8b45ad41f63ab26edea), [`87fc176`](https://github.com/schema-engine/schema-engine/commit/87fc176b269f2c3f3979547bec7a61ecb1e36871), [`2c016a9`](https://github.com/schema-engine/schema-engine/commit/2c016a9ddb83a8684ade03834db7c244550f27df), [`ed20c36`](https://github.com/schema-engine/schema-engine/commit/ed20c36e05e0d1eb909ab53c03a60efd9a993d8d), [`32a0ba4`](https://github.com/schema-engine/schema-engine/commit/32a0ba4c3b52aea6377d88cb3d272f84695fe671), [`86389f3`](https://github.com/schema-engine/schema-engine/commit/86389f39c0fc22e14530de84af24e805ed9f1828), [`0555505`](https://github.com/schema-engine/schema-engine/commit/0555505f0abe3e7e60522570a05110196e5f6a08), [`8c4ab59`](https://github.com/schema-engine/schema-engine/commit/8c4ab59bb24e8ec05805bfa367e239dbcd647390), [`679d489`](https://github.com/schema-engine/schema-engine/commit/679d48963ea1996c12af0e0ad2f1e23c86d2eaa1), [`98c70a4`](https://github.com/schema-engine/schema-engine/commit/98c70a428aab7803d90a53e425e40240b3b69cd5), [`8292128`](https://github.com/schema-engine/schema-engine/commit/8292128bf2cf08a9be70e960ccc09373557d84d9), [`b8507a3`](https://github.com/schema-engine/schema-engine/commit/b8507a39faf9a25306f484f931e1f04d7d4e0efc), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`d2cce45`](https://github.com/schema-engine/schema-engine/commit/d2cce457b7cf45e64135ee7f282a773500373bec), [`82c66fb`](https://github.com/schema-engine/schema-engine/commit/82c66fb181451921308d9a049e3e7a4073aa416e), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`be50cac`](https://github.com/schema-engine/schema-engine/commit/be50cacedade81b7507b5236c5f72a8d0fece0af), [`e5f0604`](https://github.com/schema-engine/schema-engine/commit/e5f060409e25b98825d954d4fae2f2d4f9f9d55b), [`9f7e782`](https://github.com/schema-engine/schema-engine/commit/9f7e7822c9ed508e37253c688727585adf81f271), [`def4850`](https://github.com/schema-engine/schema-engine/commit/def48507e46e1dd3da380a7c2d6e7e6e96ef670a), [`60f7941`](https://github.com/schema-engine/schema-engine/commit/60f7941a85a4d78b8f2c99e82b736140e0b28b82), [`04d5ed7`](https://github.com/schema-engine/schema-engine/commit/04d5ed77324d25c6b856b8fdce6c9b23cd05fe8e), [`5ba3cb9`](https://github.com/schema-engine/schema-engine/commit/5ba3cb90807951d49918647c3c41f7fb5fc05a22), [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00), [`9b660e0`](https://github.com/schema-engine/schema-engine/commit/9b660e069aa0fd0687f80d8253c46e5c7f3bd23d), [`9e5822b`](https://github.com/schema-engine/schema-engine/commit/9e5822b0a4aa6f2e04d7f135b6fd7cfe7b9ac604), [`9c4402f`](https://github.com/schema-engine/schema-engine/commit/9c4402f7896a87047eec11785b37d3f9f76c2e82), [`9c4402f`](https://github.com/schema-engine/schema-engine/commit/9c4402f7896a87047eec11785b37d3f9f76c2e82), [`f4e302d`](https://github.com/schema-engine/schema-engine/commit/f4e302d11103f067b14a2278215d255f6c490bf5), [`e9da839`](https://github.com/schema-engine/schema-engine/commit/e9da83981d600bcb831b37cdb399d9502cb984a0), [`075f877`](https://github.com/schema-engine/schema-engine/commit/075f8772284b54e9f8f25b2f34c5738859c7dcdc), [`f5f7019`](https://github.com/schema-engine/schema-engine/commit/f5f70191eb66ed392d0190751081fa915886d50e), [`ad78c79`](https://github.com/schema-engine/schema-engine/commit/ad78c79774f10a476074b15ec6979cb26eb92a8b), [`ae402f8`](https://github.com/schema-engine/schema-engine/commit/ae402f83155864fcd237a6b809252f35bd0d2e53), [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3), [`0945dd1`](https://github.com/schema-engine/schema-engine/commit/0945dd17ceb7b54cbb4f5b9429d8ac813b5c2346), [`78defed`](https://github.com/schema-engine/schema-engine/commit/78defed2201c07acd9b4a8357ab4df934b0f0cbb), [`cbfb83a`](https://github.com/schema-engine/schema-engine/commit/cbfb83ab425d38602d150f95eff91a98b1f9bb33), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`70aaa7e`](https://github.com/schema-engine/schema-engine/commit/70aaa7e19b14c1fe0b2e306562f430b910abc01d), [`cdf81c7`](https://github.com/schema-engine/schema-engine/commit/cdf81c7484936b1b8f896bf24cbb8b9d78424466), [`088b5b2`](https://github.com/schema-engine/schema-engine/commit/088b5b29ca8c28295b4c5dbfdc1a3c6b55869e69), [`a8ea338`](https://github.com/schema-engine/schema-engine/commit/a8ea338904a5e6d8914c645eb1542b989caa91e0), [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3), [`61ed704`](https://github.com/schema-engine/schema-engine/commit/61ed704f9e04cac85e8e2869d8eeffd0b184f164), [`a6ad9c5`](https://github.com/schema-engine/schema-engine/commit/a6ad9c51686c045e9f6c31978c7e16c3d11e4461), [`4e98530`](https://github.com/schema-engine/schema-engine/commit/4e98530647551db5728b507e740a277ed8e354a9), [`7cfd1a7`](https://github.com/schema-engine/schema-engine/commit/7cfd1a7dc2590c4982e733e0c81bcf87f4a187ff), [`59acf52`](https://github.com/schema-engine/schema-engine/commit/59acf5242217eabba089918b91b6b6316e17a85c), [`84464fe`](https://github.com/schema-engine/schema-engine/commit/84464feac6da66a2cd016a1d1576eb08666c7aef), [`54a861c`](https://github.com/schema-engine/schema-engine/commit/54a861c0acd4ab018bd7274eab5ae2971b488d1f), [`5c1893d`](https://github.com/schema-engine/schema-engine/commit/5c1893d98a0f0a68802909fb3debd77f37137b9f), [`f4ecb29`](https://github.com/schema-engine/schema-engine/commit/f4ecb290eab7e2f3539a1f53b968513556b51457), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`541bab4`](https://github.com/schema-engine/schema-engine/commit/541bab46a3f0e093f6fb32b506365c305bb34497), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`a2cb14c`](https://github.com/schema-engine/schema-engine/commit/a2cb14c3de1a73dfc9ecbc155d74e2692c5e2d22), [`9190f08`](https://github.com/schema-engine/schema-engine/commit/9190f0836360e5252864d9c0ec0b91494f92d9f9), [`50dd60f`](https://github.com/schema-engine/schema-engine/commit/50dd60f7f52b27b03b3ad0be287aa42b82767e0f), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`5c060ce`](https://github.com/schema-engine/schema-engine/commit/5c060ce3be377fe7d58264e548782e61afc8dfb2), [`855fcb1`](https://github.com/schema-engine/schema-engine/commit/855fcb160d08d24870da11352f0a4b1086046cd7), [`238fc58`](https://github.com/schema-engine/schema-engine/commit/238fc58b637e9e535bf8c9c3f90f3def12865f45), [`cbe6f84`](https://github.com/schema-engine/schema-engine/commit/cbe6f840417653ad2a3ac42652a0ab64f2fb2756), [`9316fa7`](https://github.com/schema-engine/schema-engine/commit/9316fa7d88a1f6a3b2135eed5c83053f5aa9a810), [`e0b16b3`](https://github.com/schema-engine/schema-engine/commit/e0b16b38d4b3b16e321bea519b748d5249b0f4d6), [`ffb1b58`](https://github.com/schema-engine/schema-engine/commit/ffb1b58f8753e26c94be8aa4004080d42de43288), [`d2a4966`](https://github.com/schema-engine/schema-engine/commit/d2a49667ba1aa9008743c58e483158764950efca), [`604b9e5`](https://github.com/schema-engine/schema-engine/commit/604b9e5c16cddf2490cb1ae0921520c202fd7aa6), [`ab0386d`](https://github.com/schema-engine/schema-engine/commit/ab0386d62c5ff5630cd6626c88913e016628ddbc), [`10c9d51`](https://github.com/schema-engine/schema-engine/commit/10c9d51a15a1639966a083fb4f0ce37a976d3c68), [`87087fc`](https://github.com/schema-engine/schema-engine/commit/87087fc0f66518e44becee4ad719cb04e3a8d245), [`a40eed8`](https://github.com/schema-engine/schema-engine/commit/a40eed8877e4603f6f491dd3026ea278db90dff8), [`1d102fb`](https://github.com/schema-engine/schema-engine/commit/1d102fb51db0478a68558ec75080bce38e0f8d51), [`2e06dc1`](https://github.com/schema-engine/schema-engine/commit/2e06dc1e23d838e406f784baee28c03b5080bfd2), [`530a48b`](https://github.com/schema-engine/schema-engine/commit/530a48b7c2ec9147adc330f900637f70d0be898d), [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00), [`50a157d`](https://github.com/schema-engine/schema-engine/commit/50a157dd73944bc17521db47c8ca3ee7eeaa70d2), [`c273a8d`](https://github.com/schema-engine/schema-engine/commit/c273a8d5bfa5430807d01cdbd246edad488cf94e), [`28887ae`](https://github.com/schema-engine/schema-engine/commit/28887ae379e9b8f8b169b4a26c21506279529c8e)]:
    - @schema-engine/forms@0.8.0
    - @schema-engine/layout@0.8.0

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
