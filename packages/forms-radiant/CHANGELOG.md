# @schema-engine/forms-radiant

## 0.8.0

### Minor Changes

- [#549](https://github.com/schema-engine/schema-engine/pull/549) [`fcf3685`](https://github.com/schema-engine/schema-engine/commit/fcf3685332738c79aceb684f7540505646dca7a4) Thanks [@andeeplus](https://github.com/andeeplus)! - The submission alert's `autoDismiss` hides only a success alert, as the shadcn registry block does. A submitting or error alert now stays until the next submission instead of hiding after `autoDismiss` milliseconds.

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

- [#538](https://github.com/schema-engine/schema-engine/pull/538) [`70aaa7e`](https://github.com/schema-engine/schema-engine/commit/70aaa7e19b14c1fe0b2e306562f430b910abc01d) Thanks [@andeeplus](https://github.com/andeeplus)! - A Forms Radiant form rendered on the server no longer shows a default that the browser then drops: a field's `defaultValue` naming a disabled option, a `defaultValues` entry the field refuses, or the `minItems` rows seeded from such a child default. The server render and its hydration payload start from the same checked values as the form runtime. `@schema-engine/forms` exports `collectStartValues(engine, config, defaults)`, the values `createFormRuntime` starts its container with, for a renderer that renders a form before its runtime exists.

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

- Updated dependencies [[`0f33b3f`](https://github.com/schema-engine/schema-engine/commit/0f33b3f792b71c06ccbd394edd74522ac35387d1), [`cba9997`](https://github.com/schema-engine/schema-engine/commit/cba9997df77aade300d8d5d55ad921c1c27302d4), [`4d37a60`](https://github.com/schema-engine/schema-engine/commit/4d37a60eea7ca3a596260a92aa0f077c11dc70dc), [`93750c8`](https://github.com/schema-engine/schema-engine/commit/93750c8c28e611c817e9258f82766b287be5a34b), [`539423d`](https://github.com/schema-engine/schema-engine/commit/539423d374dd511653d48e503064d43171d47ef2), [`5a41371`](https://github.com/schema-engine/schema-engine/commit/5a4137158c0ae0a88703f8b45ad41f63ab26edea), [`e5f0604`](https://github.com/schema-engine/schema-engine/commit/e5f060409e25b98825d954d4fae2f2d4f9f9d55b), [`60f7941`](https://github.com/schema-engine/schema-engine/commit/60f7941a85a4d78b8f2c99e82b736140e0b28b82), [`5ba3cb9`](https://github.com/schema-engine/schema-engine/commit/5ba3cb90807951d49918647c3c41f7fb5fc05a22), [`e9da839`](https://github.com/schema-engine/schema-engine/commit/e9da83981d600bcb831b37cdb399d9502cb984a0), [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3), [`70aaa7e`](https://github.com/schema-engine/schema-engine/commit/70aaa7e19b14c1fe0b2e306562f430b910abc01d), [`a8ea338`](https://github.com/schema-engine/schema-engine/commit/a8ea338904a5e6d8914c645eb1542b989caa91e0), [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3), [`4e98530`](https://github.com/schema-engine/schema-engine/commit/4e98530647551db5728b507e740a277ed8e354a9), [`59acf52`](https://github.com/schema-engine/schema-engine/commit/59acf5242217eabba089918b91b6b6316e17a85c), [`5c1893d`](https://github.com/schema-engine/schema-engine/commit/5c1893d98a0f0a68802909fb3debd77f37137b9f), [`f4ecb29`](https://github.com/schema-engine/schema-engine/commit/f4ecb290eab7e2f3539a1f53b968513556b51457), [`5c060ce`](https://github.com/schema-engine/schema-engine/commit/5c060ce3be377fe7d58264e548782e61afc8dfb2), [`855fcb1`](https://github.com/schema-engine/schema-engine/commit/855fcb160d08d24870da11352f0a4b1086046cd7), [`9316fa7`](https://github.com/schema-engine/schema-engine/commit/9316fa7d88a1f6a3b2135eed5c83053f5aa9a810), [`87087fc`](https://github.com/schema-engine/schema-engine/commit/87087fc0f66518e44becee4ad719cb04e3a8d245)]:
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
