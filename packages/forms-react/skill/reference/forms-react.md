# @schema-engine/forms-react

The React renderer and its hooks. The package renders a normalized form; the field widgets are your code, written by you (`forms-react-widgets.md`) or optionally copied from the shadcn registry.

## Setup

Install `@schema-engine/forms-react`, `@schema-engine/forms`, `@schema-engine/layout`, `@schema-engine/actions`, `@schema-engine/registry`, `react`, `react-dom` and `zod` (`actions` and `registry` are peers of `forms`, which forms-react does not import itself). Write your widgets with `useFormField` (`forms-react-widgets.md`) and pass them as `elements`. Build the engine once and reuse it. Optionally, a project that uses shadcn can copy ready-made widgets and recipes with `pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-form schema-engine/schema-engine/schema-engine-form-recipes`: pass `schemaFormRegistrations` from its `registrations` barrel as `elements` and `schemaFormRecipeRegistrations` from `recipes/registrations` as `recipes`, and import `recipes/recipes.css` once after Tailwind.

```ts title="react/engine.ts"
import { createFormEngine } from '@schema-engine/forms';
import { ratingFieldRegistration } from './rating-field';
import { textFieldRegistration } from './text-field';

export const engine = createFormEngine({ elements: [textFieldRegistration, ratingFieldRegistration] });
```

## Rendering

`FormRenderer` takes the form and renders it. A plain config is validated at that boundary; pass `engine.defineForm(...)` when you want the typed, normalized one. The engine comes from the `engine` prop or from an enclosing `FormEngineProvider`. Its other props are `defaultValues`, `snapshot` (the values and row ids of a container that rendered the form elsewhere, such as what a visitor typed before the server rendered it again: pass the same one to the server render and to the client that hydrates it; only the first form starts from it, and a new config or engine starts from the form it replaces), `onSubmit(values, helpers)`, `onChange(values)`, `onAction`, `onActionResults`, `navigate` (where a submit action's `redirectUrl` takes the page, `location.assign` by default), `formatIssue`, `className`, `style`, `themeStyle` (`false` renders no layout theme sheet, for a page that ships `engine.getLayout().css` itself after its `@layer` order statement, such as under a strict CSP; otherwise each form renders its own copy just before itself) and `children`, which render inside the form so they can use the hooks.

```tsx title="react/profile-form.tsx"
import type { FormSubmitHelpers, FormValues } from '@schema-engine/forms';
import { FormRenderer } from '@schema-engine/forms-react';
import { engine } from './engine';
import { ResetButton } from './hooks';

export const profile = engine.defineForm({
	id: 'profile',
	steps: [
		{
			id: 'main',
			title: 'Profile',
			elements: [
				{
					$type: 'text',
					id: 'email',
					name: 'email',
					label: 'Email',
					inputType: 'email',
					rules: [{ $type: 'required', message: 'Email is required' }],
				},
				{ $type: 'rating', id: 'stars', name: 'stars', label: 'Stars' },
			],
		},
	],
});

async function save(values: FormValues, { fetch }: FormSubmitHelpers) {
	await fetch('/api/profile', { method: 'POST', body: JSON.stringify(values) });
}

export function ProfileForm() {
	return (
		<FormRenderer engine={engine} config={profile} onSubmit={save}>
			<ResetButton />
		</FormRenderer>
	);
}
```

The form's runtime and container follow the identity of the config passed in. A new config (or engine) starts a new runtime and container that keep each value the user changed wherever the new config still has a field at that path with the same `$type`, and the current step when its id survives; a removed field is dropped, and a new field, a field the user never changed and a value the new field cannot hold start from their defaults. Touched marks and errors start empty. The form is not remounted: a field at the same path with the same `$type`, in the same step and the same group, keeps its element, focus and component state, and the visit it is in goes on, so list the runtime of `useFormRuntime` in the dependencies of an effect that uses it, and pass `key={config.id}` for a fresh form per config. The hooks read the container through its selectors, so a field re-renders only for its own value, error or flags, and a parent render alone calls neither `onChange` nor a `form_change` action. Import every hook from `@schema-engine/forms-react/hooks`.

## The hooks

- `useFormField(config)` binds a widget to one field. It is uncontrolled by default; `useFormField(config, { controlled: true })` is for a component that takes only `value` and `onChange`; `useFormField(path)` is the state of a path with no value. How to choose, and what each returns, is in `forms-react-widgets.md`.
- `useFormContext()` returns the commands over the form: `getValues()`, `setValue(name, value)`, `validate(name?)` (a path or several, resolving `{ outcome }`), `reset(values?, { owned }?)` (`owned`: the bound-default fields of a stored record that stay the user's), `setFocus(name)`, `formatIssue(issue, { path })` and `clearSubmission()`. Its `formState` is lazy: `errors`, `isValid` (the recorded errors, validating nothing) and `submission` (`status`, `failures`, `submitCount`). A component re-renders only for the keys it reads.
- `useWatch()` reads every value, `useWatch(path)` one and `useWatch([paths])` a list, and re-renders only when what it reads changes.
- `useDerived(id)` returns the `DerivedResult` of a derivation the form lists (`undefined` for an id it does not), for a component that shows it outside a bound prop, and re-renders when the result changes or settles. Use it instead of a hand-written `useSyncExternalStore` over `runtime.getDerived`, which is correct only on a mounted runtime and with a snapshot that is the same object until the result changes (a selector that builds a new object loops). While hydrating, it reads the results as they were before mount (`runtime.getServerDerived`), so a late Suspense boundary matches the server markup. A "Try again" control calls `useFormRuntime().retryDerived?.(id)` while the status is `error`.
- `useFieldArray(name)` returns `fields` (one `{ id }` per row, stable through reordering) and `append`, `prepend`, `insert`, `swap`, `move`, `update`, `replace` and `remove`. Rows keep their errors, touched state and ids through every operation, and an operation that adds a row focuses its first control.

```tsx title="react/hooks.tsx"
import { isSubmissionBusy } from '@schema-engine/forms';
import { useFormContext, useWatch } from '@schema-engine/forms-react/hooks';

export function EmailPreview() {
	const email = useWatch('email');
	return <output>{typeof email === 'string' ? email : ''}</output>;
}

export function ResetButton() {
	const { reset, formState } = useFormContext();
	const busy = isSubmissionBusy(formState.submission.status);
	return (
		<button type="button" onClick={() => reset()} disabled={busy}>
			Reset
		</button>
	);
}
```

For a wizard, `useFormWizard()` exposes `current` (the step id), `steps`, `navigating` and `next()`, `back()` and `goTo(id)`. `useFormEngine()` reads the engine the provider supplied. Recipe blocks read the active view with `useViewContext`, `useActiveStep`, `useFormNavigation` and `useViewConfig`. A child of `FormRenderer` (like `ResetButton` above) is inside the view context only when the form has a `view`; in a form without one those four throw, and `useFormWizard().current` (or `useOptionalViewContext()`) reads the step instead. After a `moved` `next`, `back` or `goTo`, focus goes to the new step's `[data-se-step]` container (it carries `data-se-step-title`, and is a labelled group with `tabindex="-1"` only while it holds focus); a custom step view should keep that element.

`useFormRuntime()` gives the runtime of the form the component sits in, which `registerFormAgentTool` takes (`forms.md`).

## Exports by entry

- `@schema-engine/forms-react`: `FormRenderer`, `FormEngineProvider` and `FormProvider`. `FormProvider` is the layer under the renderer: it reads the engine from an enclosing `FormEngineProvider`, creates the runtime and the container, and renders the `<form>` around its children with no recipe. Use it only to draw the fields yourself with `FormElements`; it takes the normalized `config` and the callback props of `FormRenderer`. Read the engine a `FormEngineProvider` holds with `useFormEngine` (from `/hooks`), which throws outside a provider, or `useOptionalFormEngine`, which returns `null`; the context itself is not exported.
- `@schema-engine/forms-react/hooks`: the hooks above, plus:
    - For a content or decoration widget with no `useFormField`, which would otherwise ignore its `grid`: spread `useFieldHost(grid?, style?)` on its element. It returns the `className`, `data-se-theme`, `style` and `data-se-<axis>` attributes of a field host, built from `gridElement(useLayoutTheme(), 'item', { grid })`, the element's authored `className` and `useFieldAppearanceAttributes()`. A widget that builds its own host on `containerStyles` adds `useFieldClassName()` to it, the classes that hide the field where its `grid` sets `hidden` and its authored `className`, or the field stays visible at those widths; `FieldGroupRoot` does. `useLayoutTheme()` is the layout theme of the engine in context (the library default outside a provider) and `useLayoutTheme().id` its id, the value of `data-se-theme`. To call the `onChange` the config passed, give it to `useFormField(config, { controlled: true, onChange })`, whose `onChange` writes and then calls it, and does neither while the field is read-only or disabled. `combineHandlers` is deprecated for that: it checks no lock.
    - `useOptionalViewContext()` is `useViewContext()` that returns `null` outside a view, `useDebounce(callback, delay)` and `useDebouncedValue(value, delay)` debounce a call and a value, and `useIsMobile()` is whether the viewport is under 768px (`false` on the server).
- `@schema-engine/forms-react/primitives`: `FormElement` renders one registered element (an element that lists `bindable` keys is given its bound props resolved, plus `derived`, and renders again when a result changes) and `FormElements` a list of normalized ones, as a container widget does for its children. `ChildGrid` is the grid of a container's children: `elements` for tracks of its own, or `subgrid` for the tracks of the grid around the container, never both. `defineRecipe(spec, { shell?, slots })` binds your own shell and slot components to a recipe spec, requiring exactly the slots the spec declares. `ViewProvider` is what a recipe's renderer wraps its blocks in so the view hooks can read the `ViewModel` (`forms.md`).
- `@schema-engine/forms-react/debugger`: `FormDebugger`, an opt-in inspector of the form's values, errors and steps. Mount it as a child of `FormRenderer`; nothing mounts it for you. Load its styles with `import '@schema-engine/forms-react/debugger.css'`, only where you render it.

`@schema-engine/forms-radiant` has the same `.`, `/primitives`, `/debugger` and `/debugger.css`, with the same meaning.

These entries export only what this package declares. `FORM_ROOT`, the path of the form's own errors, and the types of a form's issues come from `@schema-engine/forms/state-container`; `FormValues`, `FormSubmitHelpers` and `FormSubmissionState` come from `@schema-engine/forms`.
