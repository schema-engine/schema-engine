# @schema-engine/forms-radiant

The Radiant renderer for [`@schema-engine/forms`](https://www.npmjs.com/package/@schema-engine/forms), for Ecopages apps that use `@ecopages/radiant-ui`. The 17 elements and the view recipes ship in the package, so there is no copy step; an engine holds only the recipes you pass to it.

## Install

```bash
pnpm add @schema-engine/forms @schema-engine/forms-radiant @schema-engine/layout @schema-engine/actions @schema-engine/registry @ecopages/radiant-ui @ecopages/radiant @ecopages/jsx @ecopages/signals zod
```

`@schema-engine/actions` is a peer of `@schema-engine/forms`, not of `@schema-engine/forms-radiant`, which imports it nowhere; the app installs it for the engine. Use `@ecopages/radiant`, `@ecopages/jsx` and `@ecopages/signals` 0.15.4 or later and `@ecopages/radiant-ui` 0.8.13 or later.

Set `"jsx": "react-jsx"` and `"jsxImportSource": "@ecopages/jsx"` in `tsconfig.json`, and load the stylesheets once:

```css
@layer theme, base, schema-engine, components, utilities;
@import '@ecopages/radiant-ui/themes/default';
@import '@ecopages/radiant-ui/styles.css';
@import '@schema-engine/forms-radiant/index.css';
```

The layout theme sheet each form injects (none with `themeStyle={false}`, for a page that ships it itself), and the rules `index.css` gives the field hosts, fieldsets, array rows, drop zone and masked and OTP inputs, sit in the `schema-engine` cascade layer, so a class of yours on a field wins over them; the first line keeps that layer below Radiant UI's `components` layer and yours. The rules of `index.css` on Radiant UI's own components stay unlayered, so they outrank Radiant UI, and so do the shells, the wizard blocks and `appearance.css`. A theme with its own `layer` moves only the theme sheet: the rules of `index.css` stay in `schema-engine`, so keep that name in every order statement you ship, a generated template's and a separately built embed stylesheet's included: one that loads first and leaves it out fails silently, with the grid's rules beating your classes.

## Example

```tsx
import { createFormEngine } from '@schema-engine/forms';
import type { FormConfig, FormValues } from '@schema-engine/forms';
import { FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';

const engine = createFormEngine({ elements: schemaFormRegistrations });

const contactConfig: FormConfig = {
	id: 'contact',
	steps: [
		{
			id: 'details',
			title: 'Your details',
			elements: [
				{
					$type: 'input',
					id: 'name',
					name: 'name',
					label: 'Name',
					rules: [{ $type: 'required', message: 'Enter your name' }],
				},
				{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
			],
		},
	],
};

export function ContactForm({ onSubmit }: { onSubmit: (values: FormValues) => void }) {
	return <FormRenderer engine={engine} config={contactConfig} onSubmit={onSubmit} />;
}
```

## Translations

`FormRenderer`'s `messages` translates the text that no config holds: `selectedOptions`, `removeOption` (with `{label}`), `options`, `suggestions`, `clearSelection`, `showOptions`, `showSuggestions`, `noResults`, `increment`, `decrement`, `otpCharacter` (with `{index}` and `{count}`), `required` (the hidden text of a required checkbox group), `dropZoneTitle`, `dropZoneTitleMultiple`, `dropZoneUpload`, `dropZoneReplace`, `dropZoneMoreFiles`, `dropZoneAccepts`, `dropZoneSizeBetween`, `dropZoneSizeMin`, `dropZoneSizeMax`, and `locale` for a drop zone's lists and file sizes. An absent key keeps its default, and a server render writes the messages into the markup, so they hydrate alone. See [Translate the built-in text](https://schema-engine.com/docs/forms-radiant/getting-started#translate-the-built-in-text).

## Field focus

`rui-form` reports one focus and one blur per visit to a field, so a field's blur validation and the `field_focus` and `field_commit` actions follow what the user does. Moving between the controls of a field, into a popup it owns, a press of a label whose control takes focus back and a window focus loss are no leave (a label bound to no focusable control is one; the select's label focuses its trigger), and the focus the form moves itself (the first error after a failed submit) is `source: 'program'`. The label of the one-time code binds its first slot and names the group of slots, and the label of the drop zone binds its file input.

## Entry points

| Import                                            | Holds                                                                                                                                                                                                                                                                        |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@schema-engine/forms-radiant`                    | `FormRenderer`, `schemaFormRegistrations`, the recipes and the controllers                                                                                                                                                                                                   |
| `@schema-engine/forms-radiant/primitives`         | What you build elements and recipes from: `FormElement`, `FormElements`, `FormField`, `FormFieldElement`, `FieldGroup`, `RequiredMarker`, `fieldRequired`, `defineControlField`, `ChildGrid`, `defineRecipe`, the shell and recipe types, the contexts and the field helpers |
| `@schema-engine/forms-radiant/registrations`      | Each element registration by name, each loadable alone                                                                                                                                                                                                                       |
| `@schema-engine/forms-radiant/registrations/lazy` | `lazySchemaFormRegistrations`: the same registrations with the nine widgets that have a host of their own loading on first use, as one chunk, and `loadLazyElements`                                                                                                         |
| `@schema-engine/forms-radiant/index.css`          | The renderer's stylesheet                                                                                                                                                                                                                                                    |
| `@schema-engine/forms-radiant/debugger`           | `FormDebugger` and `FormDebuggerElement`, a development panel                                                                                                                                                                                                                |
| `@schema-engine/forms-radiant/debugger.css`       | The debugger's styles, loaded only where you render it                                                                                                                                                                                                                       |

A design system that draws its own `select`, `combobox`, `radio`, `checkbox-group` or `slider` wraps Radiant UI's control with `defineControlField(tag, { control, render })`: the tag holds the value the element declares, calling it again with the same tag and control replaces `render` (so a saved file works in development), and an app that does not import it carries none of it. See [Your own markup around a built-in control](https://schema-engine.com/docs/forms-radiant/form-controls#your-own-markup-around-a-built-in-control).

A minimal app builds its engine with `createFormEngine` from `@schema-engine/forms`, imports `FormRenderer` from the root, and passes the recipes its forms name in `view` (none for a single-step form) and the registrations it uses from `/registrations`; an app that registers every element can take the same list from `/registrations/lazy`, which keeps the combobox, slider, drop zone and the other six widgets that have a host out of the first load and loads them together; an app that knows its elements registers them by name instead. `@schema-engine/forms-react` has the same `.`, `/primitives`, `/debugger` and `/debugger.css`, with the same meaning.

A lazy registration holds its field unavailable until its widget is defined. A field hidden by a constraint is rendered hidden, so it loads its widget with the form, and holds nothing back until it shows. From the moment the form binds, or the client renders the field, and again before each validation, submit or step change that validates (not Back) made in code, in a form in the page or in a shadow root (a closed one loses only the retry of a failed load by a press or focus), a field whose widget has not arrived is read-only and the form reports it with a native fact, type `loadPending` and the host's tag in `params.tag`, which blocks the submit, whether a visitor or code makes it, and moves focus to the field; a chunk that fails marks the host `data-load-failed` and replaces the fact with `loadFailed`. Word both types in your `formatIssue`: the package has no text of its own. A press, focus, click or submit in the form, the next bind and the next render load a failed chunk again, importing the same URL, so a connection that is back is enough; if the network is still down or the file is gone (a deploy replaced the chunk), the field stays failed until the connection returns or the page is reloaded. See [Load widgets on demand](https://schema-engine.com/docs/forms-radiant/getting-started#load-widgets-on-demand).

On a server, import `@ecopages/radiant/server/install-ssr-runtime` before any forms-radiant entry: the entries define custom elements, which need the DOM that module installs. Outside Ecopages, call `renderToString` inside `withRadiantServerCustomElementRenderBridge` (`@ecopages/radiant/server/radiant-element-ssr`) in `hydrate` mode, or the controls print empty hosts. See [Server rendering](https://schema-engine.com/docs/forms-radiant/server-rendering).

## Documentation

- [Forms Radiant](https://schema-engine.com/docs/forms-radiant/overview): the elements, the recipes and the controllers.
- [Installation and quick start](https://schema-engine.com/docs/forms-radiant/getting-started): the peers, the JSX setting and a form that submits.
- [Layouts](https://schema-engine.com/docs/forms-radiant/layouts): shells, wizard and appearance.
- [Masked input pattern](https://schema-engine.com/docs/forms/api-reference#masked-input-pattern): fixed-width codes and separator editing. Changes from an IME reach form state when composition ends. Text typed into a server-rendered masked input before its script loads is read through the mask and published to the form.
- [Form controls](https://schema-engine.com/docs/forms-radiant/form-controls): native events, `defineControlField` and custom controls.
- [Server rendering and engine binding](https://schema-engine.com/docs/forms-radiant/server-rendering): assign the engine to server-rendered forms. To return HTML after refusing a native post, opt in by passing `snapshot` and `serverErrors` to `FormRenderer`.
- [API reference](https://schema-engine.com/docs/forms-radiant/api-reference).
- [For AI agents](https://schema-engine.com/docs/schema-engine/agent-skill): the package ships its part of the agent skill.
- [Changelog](https://github.com/schema-engine/schema-engine/blob/main/packages/forms-radiant/CHANGELOG.md): what changed in each version.

## License

MIT
