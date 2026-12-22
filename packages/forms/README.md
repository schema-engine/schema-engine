# @schema-engine/forms

The forms domain of Schema Engine: elements, validation rules, constraints, steps, the form state and the submit lifecycle, which run with no renderer. A form is a JSON document that names registered elements by `$type`. [`@schema-engine/forms-react`](https://www.npmjs.com/package/@schema-engine/forms-react) and [`@schema-engine/forms-radiant`](https://www.npmjs.com/package/@schema-engine/forms-radiant) draw it.

## Install

```bash
pnpm add @schema-engine/forms @schema-engine/layout @schema-engine/actions @schema-engine/registry zod
```

First-party schemas use the `zod/mini` entry point, and the engine reads zod only through `zod/mini` and `zod/v4/core`, so it adds no zod locale to a bundle. Registrations may use any [Standard Schema](https://standardschema.dev/) validator, and so may the slot schemas of a recipe spec. The JSON Schema export (`@schema-engine/forms/json-schema`, which an app that only validates and renders a form never imports) reads each schema the same way for an element, an action, a rule and a recipe slot: a Zod schema through the Zod converter, any other schema that sets `~standard.jsonSchema` (ArkType, or a schema you write) as what it returns (an action's must be an object at the root, or the export throws `RegistryError` `'action-arguments-not-an-object'`), and any other schema by its shape (a registration by its `$type`, a recipe slot as an open object with its appearance axes).

## Example

```ts
import * as z from 'zod/mini';
import { BaseFieldSchema, createFormEngine, defineInput } from '@schema-engine/forms';

const text = defineInput({
	$type: 'text',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('text') }),
	metadata: { name: 'Text', category: 'input' },
	value: () => z.string(),
	render: () => null,
});

const engine = createFormEngine({ elements: [text] });

const result = engine.safeValidateForm({
	id: 'contact',
	steps: [
		{
			id: 'details',
			title: 'Your details',
			elements: [{ $type: 'text', id: 'name', name: 'name', rules: [{ $type: 'required' }] }],
		},
	],
});
```

`result` is `{ success: true, data }` with the frozen, normalized config, or `{ success: false, issues }` with the `path` of every key to fix. To draw the form, give the engine and the config to a renderer: `FormRenderer` of Forms React or Forms Radiant. A renderer creates a `createFormRuntime` for each form it draws, which owns the submission, the wizard steps and every action; only a renderer author calls it.

## Entry points

| Import                                  | Holds                                                                                  |
| --------------------------------------- | -------------------------------------------------------------------------------------- |
| `@schema-engine/forms`                  | The engine, `defineInput` and `defineStatic`, the runtime, the actions and the types   |
| `@schema-engine/forms/state-container`  | The form state container, its selectors and the issue formatter type                   |
| `@schema-engine/forms/default-elements` | The contract of each default element, for a renderer to bind its `render` to           |
| `@schema-engine/forms/csrf`             | CSRF policies for the engine's requests and native posts                               |
| `@schema-engine/forms/server-errors`    | `fromProblemDetails` and `fromJsonApiErrors`, to show a server's answer on its fields  |
| `@schema-engine/forms/recipes`          | The forms recipe protocol, to write a view recipe                                      |
| `@schema-engine/forms/recipes/built-in` | The built-in recipe specs and their slot schemas                                       |
| `@schema-engine/forms/browser`          | Browser actions with consent (auto-save, reset, analytics) and `focusStep`             |
| `@schema-engine/forms/agent-tool`       | Offers a form to a browser agent as a WebMCP tool (experimental)                       |
| `@schema-engine/forms/json-schema`      | The JSON Schema export and the authoring text of an engine, as functions of the engine |
| `@schema-engine/forms/testing`          | A conformance suite for a form state container, for any test runner                    |

The `masked-input` contract requires a fixed-width pattern with at least one slot. Custom slot keys are single Basic Multilingual Plane characters. Its value declaration accepts only a value that fills the mask, so a half-filled value is a field error and `submissionSchema` refuses it on a server. `fitsMask` from `@schema-engine/forms/default-elements` is that check on its own. See [Masked input pattern](https://schema-engine.com/docs/forms/api-reference#masked-input-pattern).

Renderer authors can pass `serverErrors` beside `snapshot` when creating a runtime or state container for a refused native post. The errors clear on edit as they do after a browser submission.

The `drop-zone` value is `File[]`, for a native multipart post: `formDataEntries` sends each file as a `Blob` entry. It does not survive a JSON body (a `File` serializes to `{}`) or a hydration from `toHydration`, and the JSON Schema of `withJsonSchema(submissionSchema)` describes each file as `{}`, so a server cannot validate the files from it. To upload each file first and submit references instead, see [Upload files before submitting](https://schema-engine.com/docs/forms/engine#upload-files-before-submitting).

A server that receives a native post decodes it with `formDataValues(engine, config, formData)`, the inverse of `formDataEntries`: each field's entries become the value its element declares, and a text that cannot be that value is an issue at its path. The decoder limits the gaps it fills in indexed lists to 1,000 rows per post. See [Read a native post](https://schema-engine.com/docs/forms/engine#read-a-native-post).

## Documentation

- For direct value validation, import `ValidationStep` and `ValidationElement` from the root entry.
- [Forms](https://schema-engine.com/docs/forms/overview): what a form can do.
- [Installation and quick start](https://schema-engine.com/docs/forms/getting-started): create the engine, check JSON and render it.
- [Engine and registrations](https://schema-engine.com/docs/forms/engine): the engine, custom fields, registration error codes and configuration errors.
- [Validation](https://schema-engine.com/docs/forms/validation) and [custom and async rules](https://schema-engine.com/docs/forms/validation-custom).
- [Form state](https://schema-engine.com/docs/forms/form-state), [Wizard](https://schema-engine.com/docs/forms/wizard) and [Actions in forms](https://schema-engine.com/docs/forms/actions).
- [Derived content](https://schema-engine.com/docs/forms/derived-content): compute a value from the fields with a registered derivation, read the result, and bind an element's prop to it.
- [Issue text](https://schema-engine.com/docs/forms/issue-text), [Server errors](https://schema-engine.com/docs/forms/server-errors) and [CSRF](https://schema-engine.com/docs/forms/csrf).
- [Agent tools](https://schema-engine.com/docs/forms/agent-tool) and [API reference](https://schema-engine.com/docs/forms/api-reference).
- [For AI agents](https://schema-engine.com/docs/schema-engine/agent-skill): the package ships its part of the agent skill.
- [Changelog](https://github.com/schema-engine/schema-engine/blob/main/packages/forms/CHANGELOG.md): what changed in each version.

## License

MIT
