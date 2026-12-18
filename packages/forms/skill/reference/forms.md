# @schema-engine/forms

The engine, the config, validation timing, constraints, the container and, for renderer authors, the runtime. The terms are defined in the router (`SKILL.md`).

## Engine

`createFormEngine` takes `elements`, `recipes`, `actions`, `derivations`, `validations` (extra rules), `catalog` (extra metadata entries for the JSON Schema export), `derivationOrigins`, `layout`, `formatIssue`, `fetch`, `csrf`, `defaultWizardRecipe` and `duplicates` (`'override'`, the default, or `'error'`, which throws `duplicate-type` for a repeated element, recipe, action or derivation `$type`; `extend` takes its own and does not inherit it). It builds read-only registries (a later `$type` replaces an earlier one) and returns an immutable engine: create it once and reuse it. `engine.extend({ elements, recipes, actions, derivations, derivationOrigins, validations, catalog })` adds registrations (and origins) and inherits the layout theme, the formatter, `fetch`, `csrf` and the default wizard recipe. `FormEngine` is the type it returns: the class is not exported, so `createFormEngine` is the one way to make an engine. An app gives the engine and a config to a renderer: `FormRenderer` in `forms-react.md` or `forms-radiant.md`. The package ships no field widgets, only the contracts of the 18 default elements in `@schema-engine/forms/default-elements` (`defaultElementContracts`, and per element a schema such as `CheckboxFieldConfigSchema`, its types, its value declaration and `CheckboxElementContract`: a registration without `render`); a renderer binds `render` to a contract, and an element of your own is registered with `defineInput({ $type, schema, metadata, value, render })` (see Registrations below), and renderer packages bring the widgets.

```ts title="forms/engine.ts"
import * as z from 'zod/mini';
import { createFormEngine, defineInput, BaseFieldSchema } from '@schema-engine/forms';

export const textRegistration = defineInput({
	$type: 'text',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('text') }),
	metadata: { name: 'Text', category: 'input' },
	value: () => z.string(),
	render: () => null,
});

export const engine = createFormEngine({ elements: [textRegistration] });
```

## Registrations

You register with `createFormEngine({ elements, recipes, actions, validations })`: the engine builds one read-only registry of each from the lists, on `@schema-engine/registry`.

```ts title="forms/registry.ts"
import { createFormEngine } from '@schema-engine/forms';
import { postalCode } from './custom-rule';
import { textRegistration } from './engine';

export const appEngine = createFormEngine({ elements: [textRegistration], validations: [postalCode] });

export const elementTypes = appEngine.elements.all().map(({ $type }) => $type);

export const ruleTypes = appEngine.validations.keys();
```

Registrations are stored by `$type`, and a later one replaces an earlier one with no warning, so a list ending in your own replaces a built-in. A schema that is not a Standard Schema (no `~standard.validate`) throws at build, naming the kind and the `$type`. An element that breaks the declaration rules throws a `RegistryError` as well, with `code` `'invalid-child-paths'` (a `childPaths` other than `[{ keys: ['elements'], list: true }]`, `childPaths` on a static element, `containerKind` without `childPaths`) or `'invalid-declaration'` (no `kind`, an input with neither `value` nor `childPaths`, a container with a `value`) or `'invalid-bindable'` (a `bindable` key that is required, undeclared or owned by the engine, read from a Zod object schema, for every registration). The registries are read-only and frozen, and the objects you passed are left untouched, so there is no `register` or `clear` after the build. A registry of your own, outside a form engine, is in `registry.md`.

`defineInput` checks `childPaths` in the types, as `createRegistry` does: a key the schema does not declare is `childPathNotInSchema`, and `list: true` over a slot the schema types as no array is `listPathNotAnArray`.

Every registration is `{ $type, schema, metadata }` (an element also has a `kind`, `'input'` or `'static'`, which `defineInput` and `defineStatic` set and a registration written by hand must state): `$type` is the stable key, `schema` is any Standard Schema (Zod, Zod Mini, Valibot, Effect Schema or a hand-written one) that describes the config, and `metadata` has a `name` and optionally a `description`, `icon`, `tags` and `version`. A renderable one adds `render`; an action adds `execute`; a validation rule adds `category` and `handler`.

The engine builds four registries from `createFormEngine`: `elements` (`defineInput` for a field, `defineStatic` for display-only content), `recipes`, `actions` and `validations`. `elements` and `recipes` are for the renderer, `actions` for the runtime and `validations` for the container. Authors supply the schema's input and renderers receive its output, so register elements with `defineInput` (which also takes the `value` the control writes) and `defineStatic`, which keep the two apart.

The engine exposes what it holds as four read-only registries, `engine.elements`, `engine.recipes`, `engine.actions` and `engine.validations`, each with `get($type)`, `has($type)`, `all()`, `keys()`, `size` and `kind` (`all()` and `keys()` return frozen arrays). `engine.actions` is a lookup the actions package takes as it is: `new ActionDispatcher(engine.actions)`. `engine.generateFormConfigSchema()` exports a JSON Schema of the form config for editors, agents and other tools. It defines each element (`element:<type>`), the `validation-rule` union and the subschemas every element, step and form shares once (`grid-item`, `grid-item-breakpoint`, `grid-layout`, `grid-layout-breakpoint` and `constraint`) and writes the rest in place; `generateFormConfigSchema({ hoist: 'repeated' })`, or `libraryOptions: { hoist: 'repeated' }` on the converters of `getFormConfigStandardSchema()`, also defines every other subschema it repeats, under a name of its content (`string-fq7w5uw6`), for a shorter document that a tool reads through `$ref`. The export reads the schema of every registration (element, action, rule and recipe slot) the same way: a Zod schema (classic or Mini) through the Zod converter, any other schema that sets `~standard.jsonSchema` as what its `input()` or `output()` returns (ArkType does; Valibot and Effect Schema do not without an adapter), and any other schema as an open object listed by its `$type` or, for a recipe slot, its appearance axes. A hand-written schema exports exactly when it adds `~standard.jsonSchema`. The children of a container (an input that declares `childPaths: [{ keys: ['elements'], list: true }]`) are typed after conversion for every schema, as a union of `$ref`s to the elements its `accepts` lists (every element without it): `elements` that is optional, defaulted or readonly is typed too, an open schema is given an optional `elements` list, and a nullable `elements`, or one behind a union, throws `RegistryError` `'unreachable-child-path'` and an `accepts` name that no element registers throws `'unknown-accepted-type'`, both when you export. `engine.getSchemaCatalog()` reads titles and descriptions; the engine exposes no Zod object, so validate with `validateForm` or `safeValidateForm`. The export drops that schema's `$schema`, moves a recursive one (a root `$ref` with `$defs`) to where its references resolve, and lists it by its shape when its converter throws for the target (ArkType for `draft-04`). The engine never changes after it is built: `engine.extend({ ... })` returns a new one.

### Registering a widget

A widget is a registration, `defineInput({ $type, schema, metadata, value, render })`, and the schema is the widget's config: `z.extend(BaseFieldSchema, { $type: z.literal('...'), ...yours })`. `BaseFieldSchema` is strict and `z.extend` keeps it so: a key the schema does not declare is the config issue `forms/unknown-element-key` (`{ type, key }`), never dropped, and so is one in any object the config holds, such as a choice option, a constraint or the `grid`, at that key; for an open config spread the shape into `z.looseObject({ ...BaseFieldSchema.shape, ... })`, and never combine it with `z.intersection`. To build on a default element, extend its config schema the same way, `z.extend(CheckboxFieldConfigSchema, { $type: z.literal('consent'), ...yours })`: every default config schema is a plain strict object, a new `$type` included. A check that reads several keys stays off the config schema, since `z.extend` refuses to replace a key of an object with a check: `masked-input` is the one such element, so extend `MaskedInputFieldSchema` and add `.check(maskedInputConfigCheck)`, which its contract's schema applies. Keys follow the DOM and React names (`readOnly`, `autoComplete`, `autoFocus`). `defineInput` keeps the schema's input and output apart, so authors write the input and `render` receives the output with defaults applied. `value` declares what the control writes, as a function of the configured element that returns a Standard Schema (a rating's `max` is its bound; a select's options are an enum): `defineInput` requires it, the engine checks every submission against it, and the type of `onSubmit` comes from it. The control writes exactly what it declares (a number option is a number, not its text), and a value it refuses is the field's `valueMismatch` error, so the submit is `invalid`. A control whose `false` means unchecked sets `falseIsUnanswered: true` beside `value`, as `checkbox` and `switch` do, so `required` refuses `false` and the submission schema with it; without it `false` is an answer, such as the no of a yes or no input. An empty string or `null` is not set: the value schema is skipped for it unless the field is required (a blocking `required` rule, no `constraints` or `disabled` on it or a container around it, and no `constraints` on its step), because an optional field left empty must still submit, so `z.string().check(z.minLength(1))` alone accepts `''` and the `required` rule is what asks for a value. An empty list or object is a value its schema checks. A container widget declares `childPaths: [{ keys: ['elements'], list: true }]` (the registry's own syntax; `accepts` limits the `$type`s it takes; forms reads that one key only), `elements: elementChildrenSchema` in its schema and no `value` (its value is its children's), and renders its children with `FormElements`, which composes the paths at render time. `containerKind: 'array'` makes its children rows and needs `childPaths` beside it; a schema that declares `elements` without `childPaths` does not compile (`elementsWithoutChildPaths`), and only an input can be a container. Children are checked as authored with the registry's `safeParseTree`: a container schema that drops, renames or resizes `elements`, or defaults it to a list with elements, throws `RegistryError` `'schema-breaks-child-path'`, and a reorder is ignored. A display-only element uses `defineStatic` and declares none, and its schema extends `BaseStaticSchema`, which is `BaseFieldSchema` with `name` optional: it holds no value, so it needs no name. Without a name it is keyed by its `id` for its `constraints` (`composeParticipationPath`), and one with constraints and neither a `name` nor an `id` is the config issue `forms/constraints-without-key` (`{ type }`); a renderer passes a `name` it has, such as the submitter name of `submit`. Writing the `render` function is in `forms-react-widgets.md` and `forms-radiant-widgets.md`.

## Config

Authors supply schema input, so defaults stay optional; renderers receive schema output. `defineForm` and `validateForm` run one pipeline and throw a `FormValidationError` on an invalid form; `engine.safeValidateForm(json)` returns `{ success, data | issues }` with the config `path` of each issue; `formatIssuePath(path)` from `@schema-engine/registry` writes a path as `steps[0].elements[2].name`. An issue a schema reported has a `code` and `params` (`too_small` with `{ minimum: 3 }`), and so does one the registry creates, with a namespaced code (`registry/unregistered-type` with `params.received`, `registry/not-accepted` with `expected` and `received`, `registry/not-an-object`, `registry/missing-type`), so an editor can localize either. An issue forms finds itself has a stable `forms/` code with the offending data as `params` (`forms/duplicate-step-id` with `{ id }`), typed per code by `FormConfigIssueParams`, and a grid, appearance or recipe view issue layout finds a `layout/` code typed by `LayoutIssueParams`. A step needs an `id` and a `title`. Step ids are unique among the steps, element ids across the whole form (a step and an element may share one) and rule ids among the rules of one element; the issue is at the second occurrence, coded `forms/duplicate-step-id`, `forms/duplicate-element-id` or `forms/duplicate-rule-id` with `{ id }`.

```ts title="forms/contact-form.ts"
import { engine } from './engine';

export const contactForm = engine.defineForm({
	id: 'contact',
	validationMode: 'onBlur',
	steps: [
		{
			id: 'details',
			title: 'Details',
			elements: [
				{
					$type: 'text',
					name: 'name',
					rules: [{ $type: 'required', id: 'name-required', message: 'Name is required' }],
				},
				{
					$type: 'text',
					name: 'email',
					rules: [{ $type: 'required' }, { $type: 'email', message: 'Not an email' }],
				},
				{
					$type: 'text',
					name: 'nickname',
					rules: [{ $type: 'minLength', value: 3, severity: 'warning', id: 'nickname-short' }],
				},
				{
					$type: 'text',
					name: 'company',
					constraints: [{ field: 'email', operator: 'contains', value: '@example.com', $type: 'hide' }],
				},
			],
		},
	],
});
```

Form-level keys: `view` (a registered recipe, optional for a one-step form), `validationMode`, `reValidateMode`, `navigation` (`linear` or `free`), `payload`, `actions`, `grid` and `appearance`. A multi-step form with no `view` gets the engine's default wizard recipe, `defaultWizardRecipe`. Set, it must name a registered `wizard` recipe or the engine build throws; unset, it is `bare-controls` (`DEFAULT_WIZARD_RECIPE`) when that recipe is registered, and otherwise the form keeps no `view` and `validateForm` warns: the form then shows one step at a time without chrome, and submit acts as Next before the last step. Silence the warning by registering `bare-controls`; a renderer that owns navigation binds `bareControlsSpec` (from `@schema-engine/forms/recipes/built-in`) with its own render through `defineFormRecipe`.

## Validation timing

`validationMode` says when a field validates before a check of it has failed: `onSubmit` (default), `onChange`, `onBlur`, `onTouched` (the first blur, then every change) or `all`. `reValidateMode` (`onChange` default, `onBlur`, `onSubmit`) says when it validates once a check of it has failed. Writing the rules is in `forms-validation.md`.

## Constraints

A constraint is `{ field, operator, value, $type }` on an element. To evaluate one condition in a host (a rule of your own over a form's answers) call `constraintHolds({ field, operator, value }, values, fieldPath?)`, which decides as the form does. `field` resolves against the element that declares it: a bare name is a sibling in its parent (inside `contacts.0.email` it means `contacts.0.<field>`, inside group `address` it means `address.<field>`), a dotted name is a path from the root, and `$.name` anchors at the root, the one way a group or row child names a top-level field. `validateForm` warns once for a source where the form declares no field (an issue at the constraint's `field` with `validateForm(json, { strict: true })`, for a server that publishes authored forms), and refuses a `value` the source's value schema could never hold (`equals: 'true'` on a checkbox, an option a select lacks).

- `operator`, each with one meaning; items compare strictly (`1` is not `'1'`) and each `not_` operator is the exact opposite of its positive one, so an absent source value holds for `not_equals`, `not_in` and `not_contains`:
    - `equals`, `not_equals`: same kind as the source; two lists are equal when they hold the same items in any order. No one-item unwrap: on a checkbox group or multiple select use `contains`.
    - `in`, `not_in`: one source value, `value` a list (SQL `IN`). `in: []` never holds.
    - `contains`, `not_contains`: source text (substring) or list (item), `value` one item. A list `value` is refused, naming `in`.
    - `contains_any`, `contains_all`: source list, `value` a list. `contains_any: []` never holds, `contains_all: []` always does.
    - `greater_than`, `less_than`, `greater_than_or_equal`, `less_than_or_equal`: numbers, or text that reads as one; an empty field holds for none (use `greater_than_or_equal: 4`, not `greater_than: 3`, for "4 or more" when `3.5` is possible). `is_empty`, `is_not_empty`: `undefined`, `null`, `''`, `[]`, `{}` (an empty plain object; a `Date` is a value).
    - `equals`/`not_equals` take an item, `null` or a list of items; comparisons a number or numeric text; a `value` no source could match (an object) is refused.
    - `validateForm` refuses an operator that does not read the kind the source field's registration says it holds (`equals: 'x'` or `in` on a list field, `contains_any` on a one-value field, `contains` on a number field).
- `$type`: `show`, `hide`, `enable`, `disable`, `require`.

A hidden or disabled field, and every field of a skipped step, takes no part: it is never validated and is left out of the submitted values. A step takes `show` and `hide` constraints on fields of earlier steps. A renderer never evaluates constraints itself: it reads them from the container (`selectFieldState(snapshot, path)` gives `hidden`, `disabled` and `required`).

## Derivations

A derivation is a function of named inputs that a form document names and the engine computes: the registration is `defineDerivation({ $type, metadata, schema, input, output, derive })` (no forms type), registered with `createFormEngine({ derivations })` and listed in the form's `derivations` as `{ $type, id, inputs, ...config }`. `schema` checks the entry's own keys (never `id`, `$type`, `inputs` or `debounce`, which the engine checks), `input` the resolved inputs, `output` the answer, and `derive({ inputs, config, signal, fetch })` returns the answer or a promise of it; a synchronous one must be pure. Each input names a field (`'age'`, a dotted path, or `'$.age'` from the root) or the result of another derivation, `{ $from: 'years-left', path?: 'peak.capital' }`. `validateForm` refuses, at the path of the key: `forms/derivation-cycle` (through inputs, a field's `defaultValue` that reads a derivation, or constraints), `forms/unknown-derivation` (a `$from` that names none), `forms/derivation-inputs` (a missing or extra input name, read from the JSON Schema of `input`), `forms/derivation-input-kind` (a field that holds a kind of value the input cannot take), `forms/derivation-path` (a `path` that names no member of the `output`), `forms/derivation-row` (an input inside an array row), `forms/derivation-empty-source` (an input written as `$.`, which names no field) and `registry/duplicate-identity` for a repeated `id`. An input that names no field is a warning, an issue with `strict: true` (`forms/unknown-derivation-source`). A derivation nothing reads is fine: `getDerived` and the debugger read a result too.

The runtime computes a derivation only when something asks. `runtime.getDerived(id)` and `context.form.getDerived?.(id)` in an action answer a `DerivedResult` and never throw: `idle` with `reason: 'unmounted'` (an asynchronous derivation read before mount), `'absent'` (an input is `undefined`, `''`, `null` or in a field that takes no part) or `'invalid'` (the `input` schema refused one, or one it reads is invalid; `inputMismatch` issues hold the paths, never values), `pending` with the last `value` while an asynchronous one waits or runs, `ready` with `value`, or `error` with `issues` (`derivationFailed` when `derive` throws or rejects or a request gets a response that is not 2xx or fails, `originRefused` for an origin outside the page's and `derivationOrigins`, or a redirect that cannot be checked, `outputMismatch`, `pathMissing`, `upstreamFailed`) that keeps the last `value`. A failure is logged once per derivation and kind, without a value; the engine writes no `message` of its own. Results are not in the runtime snapshot: `runtime.subscribe` listeners are notified when the values change and when an asynchronous answer settles, and read `getDerived` again. An asynchronous derivation has one lane (one run at a time, a newer input aborts the older run and drops its answer, a `derive` that ignores `signal` holds the lane), takes `debounce` on its entry as actions do, keeps up to 32 `ready` answers per derivation for the session (`reset` clears them and aborts the run; a new config is a new runtime and an empty cache), and is `idle` with `reason: 'unmounted'` before the runtime mounts (`derive` is not called then). Declare it with `async: true`, and `derive` returns a promise (a promise without the declaration is an `error`, `reason: 'promise'`). Its `fetch` reaches the page's origin and `derivationOrigins` (exact http or https origins; `extend` adds to them) with plain http(s) URLs that carry no credentials, and a browser refuses any redirect; a `signal` of the derivation's own that times out or aborts is an `error` with `params.reason` `'timeout'` or `'aborted'`. The debugger reads every derivation, so in development it starts requests a form in production would not. `describeViewCatalog()` and `getAuthoringInstructions()` list the registered derivations and the `$from` rule. To test a registration, `runDerivation(registration, { config, inputs, fetch, origins })` from `@schema-engine/forms/testing` runs it through the same schemas and origin policy as the engine (a request without a `fetch` rejects; an asynchronous derivation returns a promise). An element binds a prop to a result: its registration lists `bindable` keys (optional or defaulted keys of its schema, on `defineStatic`, `defineInput`, `defineStaticContract` and `defineInputContract`; else a compile error and a `RegistryError` `invalid-bindable` when the engine is built; the element needs a non-empty `id`), and a document writes `{ $from, path? }` where the key takes a literal (the JSON Schema is `anyOf` both). A renderer gives `render` the resolved prop and `derived`, a map of the held `DerivedResult` of each bound key (a literal has no entry), and renders again as a result changes (`resolveBoundProps(engine, config, runtime.getDerived)` is what a renderer calls). Until a result has a value the prop is what the key's schema makes of an absent value; the resolved value must pass the key's schema, else `error` (`outputMismatch`) for that element only, and a `path` a `ready` answer lacks is `error` (`pathMissing`). A `$from` that names no derivation is `forms/unknown-derivation`, a `path` the output lacks is `forms/derivation-path`, and a derivation no other derivation and no bound element reads is warned of once (`forms/unread-derivation`). When every bound element that reads a derivation (and every derivation that reads it) is hidden, its request in flight is aborted. Set `aria-busy` on a bound element while `derived.key.status === 'pending'`; the default elements bind nothing.

## Container

`createFormStateContainer({ config, registry, defaults?, snapshot? })` builds the state of a form with no framework. `config` is the normalized form and `registry` is `engine.validations`. The runtime and both renderers build theirs for you; build one directly for a server check, a script or a renderer of your own.

```ts title="forms/container.ts"
import { createFormStateContainer } from '@schema-engine/forms/state-container';
import { contactForm } from './contact-form';
import { engine } from './engine';

export function createContactContainer() {
	return createFormStateContainer({ config: contactForm, registry: engine.validations });
}

export async function submitContact(name: string, email: string) {
	const container = createContactContainer();
	container.setValue('name', name);
	container.setValue('email', email);

	const result = await container.submit();
	if (result.outcome === 'passed') {
		result.setServerErrors({ email: { type: 'taken' } });
	}
	return { container, result };
}
```

- `validate(paths?)` records the findings and resolves `{ outcome: 'passed' | 'invalid' | 'overtaken' }`. An empty list validates nothing and omitting it validates the form. A check outrun by an edit runs once more over the same rows; only a second outrun, a removed row or a reset is `overtaken`. It rejects with a `FormValidationFailure` when a rule could not run.
- `checkValidity(paths?)` is a boolean for the state at the call, of the form or of `paths` and what is below them, read as `validate` reads them. It writes nothing and is never overtaken.
- `submit()` resolves `{ outcome: 'passed', values, setServerErrors }`, `{ outcome: 'invalid' }` or `{ outcome: 'overtaken' }`. The values are frozen, exclude fields that took no part and elements that hold no value (a named submit button), and carry the config's `payload`. They keep `Object.prototype`, so test a key with `Object.hasOwn`, not `in`. A server checks a posted body with `submit({ strict: true, values: body })`: `values` replaces every value as `setValues` does, and strict answers `{ outcome: 'invalid', refused }` with one `{ path, reason }` per key a plain submission would drop or replace (`'undeclared'`, `'excluded'` for a hidden or disabled field, `'payload'`, `'reserved-segment'`), while the fields' errors land in the snapshot as usual. Each field's value is checked against its value declaration, as validation checks it, but not the shape of a list or a group: parse with `engine.submissionSchema(config)` for that.
- `setValues(values)` replaces every value with a whole tree, such as the JSON body a browser posted, and makes the rows its arrays hold, which `setValue('rows.0.name', …)` cannot before row 0 exists. A key with a reserved segment, at any depth, is not written and comes back as `{ path, reason: 'reserved-segment' }` instead of a throw.
- A path with a reserved segment (`__x`, `constructor`, `prototype`, `__proto__`), or one naming a row its array does not have, throws a `FormPathError` with its `path` and `reason` (`'reserved-segment'` or `'missing-row'`), so a server writing posted keys can answer a refused key as a validation result. A field name with an all-digit segment (`line.0`) is refused by `validateForm`, since such a segment is a row index.
- `reportNative(facts, options?)` takes what a platform control says about its value; renderers call it, not application code. `{ held: true }` reports a fact a host owns, which the control's own `null` does not withdraw.
- `focus(path, { source })` and `blur(path)` are renderer calls too: a renderer reports one of each per visit to a field, `source` being `'program'` when the form moved focus itself. A `focus` of another path ends the visit before it as `blur` does. A visit that ends with a value that differs from the one at focus is a commit. `getFocusedPath()` is where the open visit is now, or none. `subscribeFieldEvents(listener)` publishes `{ type: 'focus', path, source }` and `{ type: 'commit', path, value, previous, source }`; they are not part of the snapshot, and a `setValue`, `setValues`, reset or row command outside a visit is neither.
- `reset(values?)` restores the defaults, or replaces them first, and clears every error, mark and fact.
- `getSnapshot()` is stable until something changes. Read it with `selectValue`, `selectFieldState` (its `error` is the one of exactly that path) and `selectFieldTakesPart` (whether the field is shown and its array rows are still there, which a renderer checks before it reads a result for the field), which return the same object while what they read is unchanged, so they are safe for `useSyncExternalStore`.
- `toHydration(container.getServerSnapshot())` is the serializable part a server hands to a client, which passes it as `snapshot` so row ids survive.
- `serverErrors` (container and runtime option, beside `snapshot`) are the errors a server answered a submission of the starting values with, in the shape `setServerErrors` takes: the container holds them as server errors from the start (in `getServerSnapshot()` too), an edit of the field or a value its rules read clears one, and `submit` or `reset` drops them. A path no field declares is a form error.

## Runtime (for renderer authors)

An app does not create a runtime: a renderer creates one for each form it draws, and an app reaches it with a hook or a controller (`useFormRuntime`, `FormController`). `createFormRuntime({ engine, config, host, onSubmit, ... })` wraps a container with the submission, the wizard and the actions. `host.focus(paths)` is the only required host member; a renderer adds `sync` and `submitNatively` when it needs them.

```ts title="forms/runtime.ts"
import { createFormRuntime, type FormValues } from '@schema-engine/forms';
import { notifyEngine, notifyForm } from './notify-action';

export function createNotifyRuntime(onSubmit: (values: FormValues) => void) {
	const runtime = createFormRuntime({
		engine: notifyEngine,
		config: notifyForm,
		host: { focus: () => {} },
		onSubmit,
	});
	const unmount = runtime.mount();
	return { runtime, unmount };
}
```

Every command resolves one string: `moved`, `submitted`, `failed`, `invalid`, `overtaken`, `refused`, `busy` or `cancelled`. One lock covers navigation and submission, so a command made while another runs is `busy`, and a reset or `unmount` revokes the one in flight (`cancelled`); a submission whose values were already captured is committed and still completes. `runtime.getSnapshot()` is `{ submission, current, navigating, steps }`, each step with `id`, `title`, `skipped`, `visited`, `complete`, `invalid` and `reachable` (`goTo` can move there); `runtime.container` is the state. Submitting is in `forms-submission.md`. The docs page is `/docs/renderer-authors/runtime`.

## Testing a container

A container of your own, or a store that must behave like this one, proves it with the conformance suite. It depends on no test runner: pass the `describe` and `test` of yours (Vitest below; Jest, Bun and `node:test` work the same), and import this entry only from a test file.

```ts title="forms/container-conformance.test.ts"
import { describe, test } from 'vitest';
import { createFormStateContainer } from '@schema-engine/forms/state-container';
import { formStateContainerConformance } from '@schema-engine/forms/testing';

formStateContainerConformance(createFormStateContainer, { describe, test });
```

Save your copy as `container-conformance.test.ts`.

## Agent tool (experimental)

`registerFormAgentTool(runtime, { name, description })` from `@schema-engine/forms/agent-tool` offers a rendered form to a browser agent as a WebMCP tool: the tool's input is the runtime's `submissionSchema`, and calling it fills the form and, with `autoSubmit: true`, submits it. It returns the function that unregisters the tool. WebMCP is an origin trial and the API may change, so nothing else in the package imports it.

## Default element contracts

`@schema-engine/forms/default-elements` holds one contract for each of the 18 default elements. A contract is a registration without `render` and `validations` (`InputContract` for an input, `StaticContract` for a display-only element), so every renderer agrees on an element's schema and on the value its control writes. For each element the entry exports its config schema (with the type inferred from it), the schema of its own keys, a `...FieldValue` declaration of what the control writes and the contract.

| `$type`            | Config schema                                                 | Own-keys schema                     | Value declaration         | Contract                         |
| ------------------ | ------------------------------------------------------------- | ----------------------------------- | ------------------------- | -------------------------------- |
| `input`            | `InputFieldSchema`                                            | `InputFieldExtensionSchema`         | `inputFieldValue`         | `InputElementContract`           |
| `textarea`         | `TextareaFieldSchema`                                         | `TextareaFieldExtensionSchema`      | `textareaFieldValue`      | `TextareaElementContract`        |
| `number`           | `NumberFieldConfigSchema`                                     | `NumberFieldExtensionSchema`        | `numberFieldValue`        | `NumberElementContract`          |
| `select`           | `SelectFieldConfigSchema`, `SelectOptionSchema`               | `SelectFieldExtensionSchema`        | `selectFieldValue`        | `SelectElementContract`          |
| `checkbox`         | `CheckboxFieldConfigSchema`                                   | `CheckboxFieldExtensionSchema`      | `checkboxFieldValue`      | `CheckboxElementContract`        |
| `checkbox-group`   | `CheckboxGroupFieldConfigSchema`, `CheckboxGroupOptionSchema` | `CheckboxGroupFieldExtensionSchema` | `checkboxGroupFieldValue` | `CheckboxGroupElementContract`   |
| `switch`           | `SwitchFieldConfigSchema`                                     | `SwitchFieldExtensionSchema`        | `switchFieldValue`        | `SwitchElementContract`          |
| `radio`            | `RadioFieldConfigSchema`, `RadioOptionSchema`                 | `RadioFieldExtensionSchema`         | `radioFieldValue`         | `RadioElementContract`           |
| `slider`           | `SliderFieldConfigSchema`                                     | `SliderFieldExtensionSchema`        | `sliderFieldValue`        | `SliderElementContract`          |
| `combobox`         | `ComboboxFieldConfigSchema`, `ComboboxOptionSchema`           | `ComboboxFieldExtensionSchema`      | `comboboxFieldValue`      | `ComboboxElementContract`        |
| `drop-zone`        | `DropZoneFieldSchema`                                         | `DropZoneFieldExtensionSchema`      | `dropZoneFieldValue`      | `DropZoneElementContract`        |
| `fieldSet`         | `FieldSetConfigSchema`                                        | none                                | none: a container         | `FieldSetContract`               |
| `input-otp`        | `InputOTPFieldConfigSchema`                                   | `InputOTPFieldExtensionSchema`      | `inputOTPFieldValue`      | `InputOTPElementContract`        |
| `phone-input`      | `PhoneInputFieldSchema`                                       | `PhoneInputFieldExtensionSchema`    | `phoneInputFieldValue`    | `PhoneInputElementContract`      |
| `masked-input`     | `MaskedInputFieldSchema`                                      | `MaskedInputFieldExtensionSchema`   | `maskedInputFieldValue`   | `MaskedInputElementContract`     |
| `arrayElements`    | `ArrayElementConfigSchema`                                    | none                                | none: a container         | `ArrayElementContract`           |
| `submit`           | `SubmitButtonSchema`                                          | none                                | none: display-only        | `SubmitButtonElementContract`    |
| `submission-alert` | `SubmissionAlertConfigSchema`                                 | `SubmissionAlertExtensionSchema`    | none: display-only        | `SubmissionAlertElementContract` |

Every config schema is `BaseFieldSchema` extended with the element's `$type` and its own keys, but `submit` and `submission-alert`, which extend `BaseStaticSchema` and take `name` as optional. The value of `select`, `combobox`, `radio` and `checkbox-group` holds only options that are not `disabled`, as a native select does not submit one: a value with a disabled option is the field's `valueMismatch` error, and a `defaultValues` entry naming one is dropped with a warning. The list of a `multiple` `select` or `combobox` and of a `checkbox-group` holds each option once, and its JSON Schema says `uniqueItems: true`. `optionValue(options)` and `optionList(options)` are those value declarations, for a custom choice element: the value is the option's own `value`, so a control whose keys are text, such as a radio group's value, maps a key back to its option before writing it. The `options` of the four choice elements are `ChoiceOptionsSchema`, a list of `ChoiceOptionSchema` (each `xOptionSchema` is that one schema), which refuses an empty `value` (`forms/empty-option-value`) and two options with the same value compared as text, `1` and `'1'` included (`forms/duplicate-option-value`, at the later option); a custom choice element reuses it for its `options`. `choiceOptions(optionSchema)` is that list for an option of a custom choice element that takes another key: pass `z.extend(ChoiceOptionSchema, { image: z.string() })`, which stays strict and keeps the empty-value check, and the list keeps the duplicate check (`ChoiceOptionsSchema` is `choiceOptions(ChoiceOptionSchema)`). An option takes `value`, `label`, an optional `disabled` and an optional `description`: text about the option that the React registry renders after the label and links with `aria-describedby` to the option (its radio or checkbox, or its listbox option in a `select` or `combobox`, whose trigger or input shows the label), so the label alone stays its name. Forms Radiant does not render `description` yet, and the value reads only `value` and `disabled`. Every count is a whole number (`input-otp` `length`, `arrayElements` `minItems`/`maxItems`, `textarea` `rows`/`cols`, `drop-zone` `maxFiles`/`maxSize`/`minSize`, `select` `size`), and the `step` of `number` and `slider` is above 0; their values hold to the `min`, `max` and `step` they declare, the step grid starting at `min`, else at a `number`'s numeric `defaultValue`, else 0, as a native input counts it (a `number` without `step` checks none). `number` and `slider` derive `min`, `max` and `step` rules from those attributes (`derivedRules`), so a typed value off them gets a field issue the `formatIssue` words. An `input-otp` value is at most `length` characters, each one its `allowedCharacters` lets in (digits, or with `alphanumeric` ASCII letters and digits), and the element derives `{ $type: 'minLength', id: 'complete-code', value: length }` (with `incompleteMessage` as its `message`, `completeCodeRule`), which an authored `minLength` at least as long replaces and a shorter one cannot relax, so the `formatIssue` words a partly filled code. A `submission-alert` `autoDismiss` is milliseconds after a success (unset or 0 keeps it); an error never hides by itself. On an error the alert shows the text of each of `snapshot.submission.failures` (the formatter's, at `FORM_ROOT`, else the failure's `message`), in Forms Radiant and the React registry alike, and its `errorMessage`, else its English default, where there is no such text. `masked-input` is for fixed-width codes (card numbers, card expiry, postcodes): its contract's schema, `MaskedInputFieldSchema` with `maskedInputConfigCheck`, accepts a `mask` only as slots (`0` digit, `a` letter, `*` any character, the keys of `definitions`, each a regular-expression source read in Unicode mode, so `\p{Lu}` is an upper-case letter and a source that only compiles without the `u` flag, such as `\-`, is refused as `forms/mask-definition` `not-regex`), `\x` escapes and plain separators that are never part of the unmasked value; an unescaped `{`, `}`, `[` or `]` and a line break are rejected, so there is no fixed text (`{text}`) and no optional section (`[...]`). Use `phone-input` for a phone number and `input` with validation for an IBAN or any value of varying length. Its value is always text, the display or with `unmask: true` the slot characters, and its value declaration refuses one that does not fill every slot (`fitsMask(value, { mask, definitions, unmask })`, exported for a widget of your own), with `params: { mask }`, so a half-filled value is a field issue and a server's `submissionSchema` refuses it too. `inputFieldExample`, `textareaFieldExample`, `maskedInputFieldExample`, `phoneInputFieldExample` and `dropZoneFieldExample` are sample configs for docs and tests. A renderer binds a contract by spreading it into `defineInput` (`defineStatic` for a display-only element) with its `render`, or binds all of them with `bindRegistry(defaultElementContracts, bindings)`, where `satisfies ElementBindings<typeof defaultElementContracts>` checks each `render` against the output of its contract's schema.

Every `phone-input` gets the core `phone` rule (E.164 shape, spaces, dashes, dots and brackets ignored, the value kept as typed) by default through its `defaultFor`, on the server and in the browser; an optional one left empty passes, `rules: []` does not remove it, a `phone` rule on the element takes the default's place (with `severity: 'warning'` it never blocks), and a host's `phone` registration (the copy-in widgets' `libphonenumber-js` check) replaces it with its own `defaultFor`. `defaultCountry` is an open string the widget reads as a `libphonenumber-js` region code (ISO 3166-1 alpha-2, such as `'DE'`): forms does not check it and holds no region list, so a form builder takes one from `libphonenumber-js` (`getCountries()`, `getCountryCallingCode(code)`). So every `phone-input` requires an international number (`+` and the calling code): a national number such as `030 1234567` is refused. `international` only chooses how the widget shows the number: a widget in national format must still write the `+` form.

The `drop-zone` value is `File[]`, for a native multipart post: `formDataEntries` (the `submit` action, the Forms Radiant native post) sends each file as a `Blob` entry. It does not survive JSON: a `File` serializes to `{}`, so a JSON body and a hydration from `toHydration` lose it, and the `submissionSchema` JSON Schema describes each file as `{}`, so a server cannot validate the files from it. To upload first and submit references, register `defineInput({ ...DropZoneElementContract, value: (config) => <reference schema>, render })` under the same `$type`, with a widget that uploads and writes the references: the shipped widgets write `File`, so value and widget change together. The React registry drop zone is copied source to edit; in Forms Radiant, write a control of your own. The host owns storage, the reference shape and holding submit while uploads run. The docs page is `/docs/forms/engine#upload-files-before-submitting`.

## View recipes

A recipe is a view of a form: a shell and slots that a renderer fills. The forms protocol, `formRecipeProtocol`, has the slots `shell`, `header`, `progress` and `actions`, in that order, and the kinds `single-step` and `wizard`; a `single-step` recipe cannot declare `progress` and a `wizard` recipe must declare `actions`. A kind says how the steps are shown, never how many there are: a wizard recipe shows one step at a time, even when the form has one, and a single-step recipe shows every step on one page, where the header names the form when more than one step is shown, and one submit submits every step. `defineRecipeSpec({ $type, kind, slotSchemas, slotDefaults?, appearanceAxes?, metadata })` declares a spec on that protocol, whose `spec.schema` is a Standard Schema, not a Zod one: validate a view with `safeParseStandardSchema` from `@schema-engine/registry`. `defineFormRecipe(spec, render)` binds a spec to a render payload: `shell` is required only when the spec declares a shell config, and `slots` holds one block for each other slot. React and Radiant each have a `defineRecipe` that fixes the payload types (`forms-react.md`, `forms-radiant.md`). A form chooses a recipe with `view: { $type, ...slots }`. `engine.describeViewCatalog()` returns the registered recipes (`$type`, `kind`, `slots`, `metadata`, `viewSchema`) and the rules for choosing a view, for editors and agents.

The built-in specs are in `@schema-engine/forms/recipes/built-in`, and `builtInRecipeSpecs` holds them by `$type`:

| Spec                    | `$type`               | Kind          | Slots                                    |
| ----------------------- | --------------------- | ------------- | ---------------------------------------- |
| `cardSpec`              | `card`                | `single-step` | `shell`, `header`, `actions`             |
| `splitScreenSpec`       | `split-screen`        | `single-step` | `shell`, `actions`                       |
| `heroBackgroundSpec`    | `hero-background`     | `single-step` | `shell`, `header`, `actions`             |
| `bareControlsSpec`      | `bare-controls`       | `wizard`      | `actions`                                |
| `cardWizardSpec`        | `card-wizard`         | `wizard`      | `shell`, `header`, `progress`, `actions` |
| `wizardSpec`            | `wizard`              | `wizard`      | `shell`, `header`, `progress`, `actions` |
| `sidebarWizardSpec`     | `sidebar-wizard`      | `wizard`      | `shell`, `header`, `progress`, `actions` |
| `heroWizardSpec`        | `hero-wizard`         | `wizard`      | `shell`, `header`, `progress`, `actions` |
| `splitScreenWizardSpec` | `split-screen-wizard` | `wizard`      | `shell`, `header`, `progress`, `actions` |

The same entry exports the slot config schemas they are built from, each a strict Zod Mini object with its inferred type: the shells `CardShellConfigSchema`, `HeroShellConfigSchema`, `SplitScreenShellConfigSchema` and `SidebarShellConfigSchema`, the header `StepHeaderConfigSchema`, the progress `MinimalProgressConfigSchema` and `StepIndicatorsConfigSchema`, and the actions `WizardActionsConfigSchema` and `FormActionsConfigSchema`. A label template in them takes `{current}` and `{total}`, which `formatStepLabel(template, current, total)` fills. `stepHeaderContent(headerConfig, { kind, form, step })` is the title, description and counter a step header shows (the form's title and description, and no counter, when a single-step recipe shows more than one step). The header's `showTitle: false` (default `true`) hides the title only visually: renderers keep it as the heading, with a visually hidden class, so it still names the form or step for a screen reader; when it is all the header shows, the whole header is visually hidden and the shell leaves no empty header band. The `wizard` shell takes the card's `appearance` (`size` and `surface`), so a `view` keeps its `shell` when `$type` moves between `card` and `wizard`; its stack shell stays frameless until a `surface` is picked.

A recipe block reads the view from a `ViewModel`: `kind`, the resolved `viewConfig`, `form`, `steps` (the steps that are not skipped, each with `index`, `total` and `isActive`, `isCompleted`, `isInvalid` and `isVisited`), `activeStep`, `currentStepIndex` and `navigation`. `getSlotConfig(viewConfig, slot, schema)` reads one slot typed, without parsing it again. For a renderer of your own, `getViewRecipe(engine, config)` resolves the recipe a form's `view` selects (`undefined` without a `view`, and a throw for a `$type` the engine has not registered), and `projectViewSteps`, `createViewNavigation` and `buildViewModel` build the model from the runtime's step states and commands. All of these come from `@schema-engine/forms/recipes`.

## Normalized configs and values

- `defineForm`, `validateForm` and `validateElement` return configs frozen and owned by their engine. `isNormalizedFormConfig(value, owner?)` and `isNormalizedElementConfig(value)` tell one; Only an engine brands a config: a test that needs one validates it with an engine. `getElementContainerKind(element)` is the container kind (`object` or `array`) a normalized element carries, and `getElementChildren(config)` the `elements` of a container. `assertFormEngine(engine, config)` throws when a render host has no engine to normalize authoring input with.
- `mergeControlProps(controlProps, htmlAttributes)` lays an element's `htmlAttributes` under the props the engine controls (identity, accessibility, disabled); pass static props only and wire handlers after.
- `formDataEntries(values)` is the form's one `FormData` wire format (dotted names, indexed rows, repeated names for plain and file arrays, a `Date` as ISO text, `true` as `'on'`, nothing for `false`, `null` or an empty list or object), sent by the `submit` action and the Forms Radiant native post.
- `formDataValues(engine, config, formData)` is its inverse, for a server that receives a native post: each field's entries become the value its element declares (read from the JSON Schema of its `value`: a number's text a number, `on` a boolean's `true` and a missing name `false`, an option's text that option's value, a repeated name a list, indexed names rows, `''` stays `''`, entries of a schema with no such JSON Schema as sent). It returns `{ success: true, values }`, or `{ success: false, values, issues }` with `issues` by field path (`{ type: 'valueMismatch', params: { expected } }`, the shape `setServerErrors` takes) for a text that cannot be its field's value. Undeclared names are dropped and `payload` keys take the config's values. Check the result with `validateFormValues` and `engine.submissionSchema(config)` as you would the values of `onSubmit`.
- `getValueAtPath(values, path)` and `setValueAtPath(values, path, value)` read and write a dotted path, and `createDebounceScope()` makes keyed debounce state of its own, the kind a rule's `debounceScope` is. `toFieldArrayValue(rowIds, commands)` from `/state-container` turns an array's row ids and its `fieldArray(path)` commands into the field array a binding hands to its widgets, the same object until the rows change.
- `registerFormAgentTool` also takes `autoSubmit` (default `false`, so a person confirms the submit) and `formatIssue` (default: the engine's).

## Renderer-author helpers

For a renderer of your own. An application does not call these.

- Layout: `getRenderableSteps(config, currentStep, recipe)` is the steps to paint, given the recipe the `view` selects (`getViewRecipe`): every step on one page for a single-step recipe, otherwise (a wizard recipe or no `view`) only the current one. `isOnePage(recipe)` is that rule, which the runtime's submit and triggers follow too. `stepGrid(config, step)` the grid that lays out a step's fields (the step's own `grid` replaces the form's), and `gridTrackItems(elements)` the elements whose placement counts the tracks of that grid, which you pass as `elements` to `gridElement(theme, 'grid', { grid, elements })` of `@schema-engine/layout` so a grid takes twelve tracks when a child of a subgrid sets a `width`.
- Paths: a scope is where a field renders (a name prefix, a naming strategy and an instance id). `composeFieldName`, `composeFieldId` and `composeElementKey` build the name, the HTML id and the React key from an element and its scope, `arrayItemScope(arrayName, index, instanceId, { scalar? })` and `objectFieldScope(name, parent?)` build the scope of an array row and of a group, and `applyFieldOverlay(config, overlay)` returns a shallow copy of the frozen config with the overlay's `name`, `id` and `instanceId`.
- Values: `collectStartValues(engine, config, defaults)` is the values the form starts with, as `createFormRuntime` checks them (a container's default beats a field's own, which fills what it leaves out; of two at the same level the first in document order is used, key by key, with a warning; a default that does not match its field is dropped at the deepest path the check knows, a cell of a row and not the list, and that path starts from the next default in rank that matches, since a refused default is not a value); `checkStartValues(engine, config, defaults)` is the same as `{ values, dropped, conflicts }`, with config keys and no logging; `collectInitialValues(elements, defaultValues)` is the same merge unchecked (the fields' defaults under the given ones, each array padded to `minItems`), `seedArrayRows(element, rows, scalar)` the rows of an array container and `createArrayRowDefault(element, scalar)` the value of one new row. `usesScalarArrayItem(element, children)` is whether the rows are scalars (`tags.0`) or records (`users.0.name`), decided by the config alone, and `flattenStepElements(steps)` is every element of the steps.
