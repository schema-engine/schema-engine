# Agent tool

Experimental. `registerFormAgentTool` offers a rendered form to a browser agent as a [WebMCP](https://developer.chrome.com/docs/ai/webmcp) tool. WebMCP is an Origin Trial and its API may change. Import it from `@schema-engine/forms/agent-tool`: no other entry imports it, so a form that does not use it carries none of it.

```ts
import { registerFormAgentTool } from '@schema-engine/forms/agent-tool';

const unregister = registerFormAgentTool(runtime, {
	name: 'send_feedback',
	description: 'Fill in the feedback form',
	autoSubmit: false, // the default: fill, and wait for the user
});
```

The imperative API is used (`document.modelContext.registerTool(tool, { signal })`), not the declarative `toolname` on a `<form>`: the engine has the schema, and it runs the submission itself. The function does nothing on the server and where `document.modelContext` is missing, and the returned function removes the tool by aborting the signal it registered with.

- **Schema.** `inputSchema` is the JSON Schema of the runtime's `submissionSchema` (`withJsonSchema`), each parameter described by its field's label and help text. A value schema with no JSON Schema throws at registration.
- **Input.** `execute(input, { signal })` checks the input against the same schema without requiring any key, so a value of the wrong type is refused before it touches the form. It writes the values into the runtime's container in one change (`container.write`), as a person's edits arrive, except to a `readOnly` field, which the schema marks and a person cannot change either. A list row keeps the values of its read-only fields when it can be recognised by the values an agent can write (there is no row id to send); a row that is new, changed, or not to be told from one holding other read-only values starts them from the row's defaults.
- **Submission.** With `autoSubmit` it then calls `runtime.submit()`: the same validation, constraints, value check, actions and `onSubmit` as a human submit. In a wizard it submits again after each step it moves past, so the answers fill the steps they make active and a skipped step's values are not submitted. A refused submission returns its issues as text, worded by the form's `formatIssue` (the option, else the engine's).
- **`autoSubmit`** is for forms that only read or change something low risk and reversible. Left `false`, the tool fills the form and says it waits for the user.
- **Abort.** A call aborted before it writes changes nothing. One aborted while the form is checked gives up only the submission it started (a Next or a submit of the user's runs on), at once, without waiting for a rule, a step action, a derived default or bound options, so it submits nothing. It takes its write back (the values, read-only ones included, and which fields were the user's over a bound default) where it still stands: a field or list changed since is left alone, rows made anew that read the same included, and nothing is taken back once the form was reset. A list it gives back has new rows. It also goes back to the step the user was on, never forward, since that would check the steps again, and does not wait for the actions of that step change, so the form may still be on its way there when the call ends. Once the actions and `onSubmit` of a submission have started it runs to its end, and nothing is taken back.

The binding hands the runtime over: `useFormRuntime()` in `@schema-engine/forms-react/hooks`, `FormController.watchRuntime` in `@schema-engine/forms-radiant`.

A derivation is not a field, so it has no parameter: the schema lists the fields a person fills in, and a value a derivation computes is read with `runtime.getDerived`, not written. The tool neither reads nor writes one; its result follows from the fields the tool sets.
