# @schema-engine/forms-radiant

The Radiant renderer. Widgets and recipes ship in the package (no copy step), and the elements are Radiant UI custom elements.

## Setup

Install the peers (`@schema-engine/forms`, `@schema-engine/layout`, `@schema-engine/registry`, `@ecopages/radiant-ui`, `@ecopages/radiant`, `@ecopages/jsx`, `@ecopages/signals`, `zod`) and `@schema-engine/actions`, a peer of `forms` that forms-radiant does not import itself, and import one Radiant UI theme, its stylesheet and the package's once in the global stylesheet: `@ecopages/radiant-ui/themes/default`, `@ecopages/radiant-ui/styles.css` and `@schema-engine/forms-radiant/index.css`, after the order statement `@layer theme, base, schema-engine, components, utilities;` (the layout theme sheet and the rules for the renderer's own elements sit in `schema-engine`, so a host class on a field wins over them; the renderer's rules stay in `schema-engine` whatever `layer` the theme names, so keep `schema-engine` in the order statement); name `schema-engine` in every order statement the host ships, a generated template's and a separately built embed stylesheet's included, since one that loads first and leaves it out fails silently. The engine is `createFormEngine`, and the packaged widgets are `schemaFormRegistrations`. The view recipes are opt-in: pass the ones a form's `view.$type` names, as `createFormEngine({ elements, recipes: [WizardRecipe] })`.

```ts title="radiant/app-engine.ts"
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@schema-engine/forms-radiant';

export const engine = createFormEngine({ elements: schemaFormRegistrations });
```

`FormRenderer({ engine, config, onSubmit })` renders the form, and the same config as React works. Its other props are `defaultValues`, `snapshot` (the values and row ids of a container that rendered the form elsewhere, such as what a visitor typed, which the form renders and starts from), `serverErrors` (the errors by field path, as `setServerErrors` takes them, that the server refused that snapshot with: a server render prints each in its field's error region and marks the control `aria-invalid`, and the client's container starts with them as server errors, which an edit clears), `onChange`, `onAction`, `onActionResults(results, trigger)` (as in React; the same results reach the bubbling `se-action-results` event), `navigate(url)` (where a submit action's `redirectUrl` takes the page, `location.assign` by default), `formatIssue`, `messages` (translations of the text no config holds: `selectedOptions`, `removeOption` (with `{label}`), `options`, `suggestions`, `clearSelection`, `showOptions`, `showSuggestions`, `noResults`, `increment`, `decrement`, `otpCharacter` with `{index}` and `{count}`, `required` (the hidden text of a required checkbox group), `dropZoneTitle`, `dropZoneTitleMultiple`, `dropZoneUpload`, `dropZoneReplace`, `dropZoneMoreFiles`, `dropZoneAccepts`, `dropZoneSizeBetween`, `dropZoneSizeMin`, `dropZoneSizeMax`, and `locale` for a drop zone's lists and file sizes; every key optional, an absent one keeps its default; a server render writes them on `se-form-renderer`, which hydrates with them), `action` and `method` (a native post target, used when there is no `onSubmit`), `class`, `style`, `children` (rendered inside the form after its fields, such as `FormDebugger`) and `themeStyle` (`false` renders no layout theme sheet inside the form, for a page that ships `engine.getLayout().css` itself after its `@layer` order statement; otherwise each form renders its own copy). Rendered on the server, the engine is not serialized into the markup, so the app assigns it to each `se-form-renderer`, before or after the renderer upgrades, and the hosts below follow it when it arrives or changes. A client-side router that swaps in a parsed page does not upgrade it first: bind in the router's `eco:before-swap` event, on `event.detail.newDocument`.

```ts title="radiant/bind-engine.ts"
import type { FormRendererElement } from '@schema-engine/forms-radiant';
import { engine } from './app-engine';

export function bindEngine(root: ParentNode): void {
	for (const renderer of root.querySelectorAll<FormRendererElement>('se-form-renderer')) {
		renderer.engine = engine;
	}
}
```

A test of the binding builds the element and checks the renderer holds the engine:

```ts title="radiant/bind-engine.browser.test.ts"
import { expect, test } from 'vitest';
import { engine } from './app-engine';
import { bindEngine } from './bind-engine';

test('the packaged engine registers the default widgets, and an app binds it to every renderer', () => {
	expect(engine.elements.get('input')?.$type).toBe('input');

	const renderer = document.createElement('se-form-renderer');
	document.body.append(renderer);
	bindEngine(document);

	expect((renderer as unknown as { engine: unknown }).engine).toBe(engine);
});
```

Save your copy as `bind-engine.browser.test.ts`.

## What the elements do

- `se-form-instance` creates the form's runtime and container from the normalized config, the engine, the defaults and, for its first form, the snapshot it was given (the server's, or the `snapshot` of `FormRenderer`), mounts the runtime on connect and unmounts it on disconnect. A new config, engine or `defaultValues` is a new container; moving the instance keeps it. A new config or engine keeps each value the user changed wherever the new config still has a field at that path with the same `$type`, and the current step when its id survives; that field, when it is in the same step and the same group, keeps its element and its focus, and the visit it is in goes on; new `defaultValues` start a fresh form. It keeps only what an element can do: focus, syncing the controls, the native submit with its CSRF field and the `se-action-*` events. After a `moved` `next`, `back` or `goTo` it focuses the new `se-form-step` (it carries `data-se-step-title`, and is a labelled group with `tabindex="-1"` only while it holds focus), once the step is shown.
- `rui-form` is the control bridge. The instance hands it the container with `connect`; it sends each control's value and native validity into the container through `setValue`, `focus` and `blur` (one of each per visit to a field, `focus` marked `source: 'program'` when the form moved it) and `reportNative`, presents the container's errors and warnings, and owns the submit event and `FormData`. Controls inside a `rui-field` dispatch native `input` and `change` events, which the bridge reads.
- `se-field` (`FormField`) is the field host: it follows the container's `disabled` and `required` for its path. A `render` that always disables its element has no way to say so: when a `disable` constraint is active at the first render and later releases, the element is enabled. Write `disabled: true` in the config for an element that stays disabled.
- A constrained or bound element has one host, which has no box (`display: contents`, class `se-grid-contents`): what `render` returns is the only box on the grid, so a custom `render` applies its `config.grid` itself. `se-element` (`data-se-element-path`) shows or hides a constrained element. `se-live-element` is the host of a static element whose disabled or required state can change (a constraint of its own or of a container around it disables, enables or requires; one that only shows or hides does not count), and of an element that binds a key it lists in `bindable` (`defineStatic` and `defineInput` take it; a document writes the key as `{ $from, path? }`, the result of a derivation), or of a field that binds its `defaultValue`, and hides it too when it is constrained. It finds the element in the form's config by its `id` (a static or a field with a bound default with no `id`, by its place in the config, which a copy a custom container makes does not have; a bound element otherwise needs an `id`), resolves the bound props with `resolveBoundProps`, hands `render` the resolved props and `derived`, and renders again only when a result, the disabled or required state or the field's value changes; a read of a hidden element or a removed row starts no request. The server prints each element with the results of an unmounted runtime, as React does (a synchronous derivation is `ready`, an asynchronous one `idle` with reason `unmounted`). A "Try again" element of your own reads `getDerived(id)` from the runtime that `FormController.watchRuntime` gives, subscribes to it, and calls `runtime.retryDerived?.(id)`. The host holds no derivation code and renders the element in the engine, values, row ids and participation scopes of the first render. Any other element has no host.

There is no global active form and no hooks: an element reads the form it belongs to with a `FormController`.

## FormController

`new FormController(host)` resolves the nearest `se-form-instance` around a host element on each use, so it is safe across a config change. `container` is the form's `FormStateContainer`, `undefined` until the instance has one; every command and read goes through it. `select(selector)` returns a signal over a pure selector of the snapshot, `formatIssue(issue, { path })` is the text the form shows for an issue, `wizard` is a signal over the wizard (`current`, `steps`, `navigating`, `next()`, `back()`, `goTo(id)`), `submission` a signal over the submission, and `clearSubmission()` hides the outcome of the last submission. Both signals read `undefined` while the form has no runtime.

```ts title="radiant/controller.ts"
import { FormController } from '@schema-engine/forms-radiant';

export function containerOf(host: HTMLElement) {
	return new FormController(host).container;
}
```

Create a signal once, as a field, and read it inside an `effect` or `subscribe` to it; `select` reads `undefined` while the form has no container. `FormEngineController` does the same for the nearest renderer's engine (`engine`, `ready`, `connect`, `disconnect`).

`controller.watchRuntime(callback)` calls back with the runtime of the form the element sits in, now and each time the form replaces it, for `registerFormAgentTool` (`forms.md`).

Writing a widget, a custom control host or your own markup around a built-in control is in `forms-radiant-widgets.md`.

## Exports by entry

- `@schema-engine/forms-radiant`: `FormRenderer` (and the `FormRendererElement` behind it), the controllers and the recipes. The views inside `FormRenderer` are not exported.
    - Each recipe loads only when you pass it to `createFormEngine({ recipes })`, and a view of a recipe the engine does not hold fails validation (`No registration for $type 'wizard'. Register it with createFormEngine({ recipes: [...] }).`). `radiantRecipes` lists all nine, which bundles every shell and block: `CardRecipe`, `SplitScreenRecipe`, `HeroBackgroundRecipe`, `BareControlsRecipe`, `WizardRecipe`, `SidebarWizardRecipe`, `CardWizardRecipe`, `HeroWizardRecipe` and `SplitScreenWizardRecipe`. The default wizard recipe is `DEFAULT_WIZARD_RECIPE` of `@schema-engine/forms` (`forms.md`), and Radiant's is `BareControlsRecipe`: a multi-step form with no `view` on an engine without it still validates, logs a warning that names `bare-controls`, and renders one step at a time with no Back button and no stack shell, so pass `BareControlsRecipe` (or set `view.$type` and pass that recipe).
    - `schemaFormRegistrations` is the one value for every element, in registration order, for `createFormEngine({ elements })`.
    - `phone-input` has no registration in the package: its widget and its `phone` rule are copy-in source (`radiant-phone-input.tsx`, `radiant-phone-number.ts`, `radiant-phone-input.css`) on the Phone input page of the docs, because they need `libphonenumber-js`. Without the copy, a `phone` rule checks E.164 syntax only, and a form with a `phone-input` element fails as unregistered.
- `@schema-engine/forms-radiant/registrations`: one registration per default element contract, bound to its Radiant component: `InputElementRegistration`, `TextareaElementRegistration`, `NumberElementRegistration`, `SelectElementRegistration`, `CheckboxElementRegistration`, `CheckboxGroupElementRegistration`, `SwitchElementRegistration`, `RadioElementRegistration`, `SliderElementRegistration`, `ComboboxElementRegistration`, `DropZoneElementRegistration`, `FieldSetRegistration`, `InputOTPElementRegistration`, `MaskedInputElementRegistration`, `ArrayElementRegistration`, `SubmitButtonElementRegistration` and `SubmissionAlertElementRegistration`. Each spreads its default element contract with its Radiant `render` (`satisfies ElementBinding` checks it) and loads only that component, so `createFormEngine({ elements: [InputElementRegistration, SelectElementRegistration] })` bundles only those widgets. The recipes load only when passed.
- `@schema-engine/forms-radiant/registrations/lazy`: `lazySchemaFormRegistrations` (the 17 registrations of `schemaFormRegistrations`, same order and contracts, with the nine that have a host of their own loading on first use through `import()`; the nine widgets arrive as one chunk, so a form that renders one downloads all nine) and `loadLazyElements(registrations)`. A render on a server starts no load, so a server awaits `loadLazyElements` before its first render; a server-rendered widget becomes live when its chunk arrives. A lazy field is read-only and holds a `loadPending` error that blocks the submit until its widget is defined, and a chunk that fails replaces it with `loadFailed`, which a press, focus, click or submit in the form retries (a retry that finds the network down leaves it failed until one succeeds or the page is reloaded). Word both issue types in `formatIssue`; the package has no text. Prefer registering only the elements a form uses, by name, which is the way to lazy-load nothing and ship only that; the lazy list is for an app that registers everything (several pages, configs not known in advance), and its gain is less JavaScript to parse on first load (about 63 KiB minified) but only about 4 KiB Brotli on the wire. The debugger and `@schema-engine/forms/agent-tool` are entries of their own: load them with a plain `import()`.
- `@schema-engine/forms-radiant/primitives`: what you build elements and recipes from.
    - `FormField` and `FormFieldElement` (the `se-field` host), `FieldGroup` (`FormField` plus the label, required marker, description and error read from the element's `config`: `<FieldGroup config={config}>`, with `labelPlacement`, `labelFor` and `defaultValue` for the differences), `RequiredMarker` and `fieldRequired(config)` (the marker `se-field` shows and hides, and whether the config marks the field required, for a control that renders its own label with `labelPlacement="none"`), `FormElement` (one element), `FormElements` (a list of normalized elements, as a container widget renders its children) and `ChildGrid`, the grid of a container's children: `elements` for tracks of its own, or `subgrid: true` for the tracks of the grid around the container, never both.
    - `defineControlField(tag, { control, render })`, your own markup around the Radiant UI control of `select`, `combobox`, `radio`, `checkbox-group` or `slider` (`forms-radiant-widgets.md`).
    - `defineRecipe(spec, { shell?, slots })` binds your own shell and slot factories to a spec from `defineRecipeSpec` (`@schema-engine/forms/recipes`), requiring exactly the slots the spec declares; importing it loads none of the built-in recipes. The types are `FormShellProps`, `FormShellComponent`, `FormMeta` and the `RadiantRecipe*` payload types. A slot factory receives `meta`, the slot's `slotConfig` and the recipe's `kind`, which tells a header whether every step is on one page (`single-step`).
    - `formInstanceContext` (the wizard, `isWizard`, `meta`, `submission`, `runtime` and `formatIssue`) and `formEngineContext` (the renderer's `engine`, `formatIssue` and `messages`), which the hosts publish to the blocks and recipes of a renderer. An app reads the form with a controller instead.
    - `combineHandlers(controllerHandler, propsHandler?)` returns a handler that calls the controller's, then the one the config passed. `mergeFieldGridHost(grid?, style?, theme?)` returns a field host's grid `className` to put beside your classes, its placement `style` (both those of `gridElement(theme, 'item')`, with your style on top) and the `themeId` to set as `data-se-theme`: of the layout theme given, else the rendering engine's, else the default theme's.
- `@schema-engine/forms-radiant/debugger`: `FormDebugger` (and the `FormDebuggerElement` behind it), an opt-in inspector of a form's values, errors and steps, for development. Load its styles with `@import '@schema-engine/forms-radiant/debugger.css'` after `index.css`; the root and `index.css` carry neither.
- `@schema-engine/forms-radiant/index.css`: the renderer's stylesheet.

On a server, import `@ecopages/radiant/server/install-ssr-runtime` before any entry above: each defines custom elements, which need the DOM it installs. Outside Ecopages, render with `withRadiantServerCustomElementRenderBridge(() => renderToString(view, { mode: 'hydrate' }))` (`@ecopages/radiant/server/radiant-element-ssr`): without the bridge the select, combobox, radio, checkbox group and slider print empty hosts and the form carries no config to hydrate from. `@schema-engine/forms-react` has the same `.`, `/primitives`, `/debugger` and `/debugger.css`, with the same meaning.
