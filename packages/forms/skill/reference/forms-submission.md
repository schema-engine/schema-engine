# Submission

What happens between the submit button and the server, and how the server's answer comes back. The container and the runtime are in `forms.md`.

## The sequence

On the last active step a submit validates every active step, then runs the `form_submit_start` and `form_submit` actions, then `onSubmit`, then `form_submit_success` or `form_submit_error`, then `form_submit_complete`. `onSubmit(values, helpers)` runs unless a submit action failed with `shouldContinue: false`, and a rejection fails the submission; why it failed is in `snapshot.submission.failures`, as issues the formatter words. `values` are what passed, without the fields that took no part and without any key no field declares, with the config's `payload`. The values the derived schema returns are frozen; with `validateForm(json, { values })` they are the application schema's output, exactly as it returns it. Each field's `value` declaration runs with its rules (once none reports an error, and not on an optional empty value), so a value it refuses is the field's error `{ type: 'valueMismatch', source: 'validation', params? }`, with no `message` (`formatIssue` words it), and the submit is `invalid`. After validation passes and before the actions, the runtime parses the values with `engine.submissionSchema(config)`, the schema composed from each input's `value` declaration (and then with your own schema when the form was bound with `engine.validateForm(json, { values })`); a mismatch there is what no field holds (a list or group of the wrong shape, an asynchronous value schema, your own schema), so the submission fails with a form-level `valueMismatch` issue at its path, is logged, and `onSubmit` is not called. A key is required in that schema only when its field has a blocking `required` rule (not `severity: 'warning'`) and nothing around it has `constraints` or `disabled`; an optional leaf field's empty value (`''` or `null`) is submitted as it is (a list or a group has none: its empty value is its empty list or object). `engine.defineForm` of a literal config types `onSubmit`, `onAction` and `defaultValues` from the config, and a JSON config gets `FormValues` or the output of its `values` schema.

## What the JSON Schema of a submission guarantees

The JSON Schema of `engine.submissionSchema(config)` (`~standard.jsonSchema`, what an OpenAPI document or an agent tool is given) is the shape of the values: keys, types, each field's `value` declaration (an option enum, a bound such as a rating's `max`), a list's `minItems` and `maxItems`, and the keys of fields that are always required (a required text field still accepts `''`). It carries no other rule (`minLength`, `maxLength`, `pattern`, `email`, `url`, `uuid`, `min`, `max`, `step` or a rule you register), and a field with `constraints` or `disabled` (or in a container or step that has them) is optional in it even with a `required` rule; `~standard.validate` of that schema checks the same shape and no rule, so a value it accepts can be one the form refuses. For the full check, run the engine's validation on the server, `validateFormValues({ steps, values, registry: engine.validations, debounceScope })` (`createDebounceScope()`), which applies every rule and constraint and answers the issues by field path.

## onSubmit, server errors and CSRF

`helpers.fetch` is the engine's `fetch` with its CSRF policy applied, so send the values with it and add no token yourself. `helpers.setServerErrors` shows the server's answer to this submission on the fields it names; `FORM_ROOT` stands for the form. Paths are those of `values`, an error is dropped when its row is gone, and it is cleared when its path (or a path its rules read) is edited. Two helpers turn a response into that input: `fromProblemDetails` (RFC 9457 with the `errors[]` extension) and `fromJsonApiErrors`. They throw a `ServerErrorsInputError` for a shape they do not know rather than guess. An `onSubmit` that rejects after `setServerErrors` gave `FORM_ROOT` issues (a problem with no `errors`: rate limited, form closed) fails with those issues as `snapshot.submission.failures`, each with its own `type`, `params` and `message`, instead of `callbackFailed`, so the `submission-alert` shows the server's `detail` and a formatter can word it by `type`; one that resolves still succeeds.

`csrf.fromMeta`, `csrf.fromCookie` and `csrf.custom` build the policy. The token is read when a request is made and never kept. It goes as `header` on a same-origin `POST`, `PUT`, `PATCH` or `DELETE` made with the engine's `fetch`, and as a hidden `field` input in a native post.

```ts title="forms/submission.ts"
import { createFormEngine, type FormSubmitHelpers, type FormValues } from '@schema-engine/forms';
import { csrf } from '@schema-engine/forms/csrf';
import { fromProblemDetails } from '@schema-engine/forms/server-errors';
import { textRegistration } from './engine';

export const csrfEngine = createFormEngine({
	elements: [textRegistration],
	csrf: csrf.fromMeta('csrf-token', { header: 'x-csrf-token', field: '_csrf' }),
});

export async function onSubmit(values: FormValues, { fetch, setServerErrors }: FormSubmitHelpers) {
	const response = await fetch('/api/contact', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(values),
	});
	if (!response.ok) setServerErrors(fromProblemDetails(await response.json()));
}
```

An error set on an earlier step moves the wizard there. An error is applied only while it is the latest submission and no reset came between, so a late answer to an old submission does nothing.

## Outcomes

A submit command resolves `submitted`, `failed`, `invalid` (errors are shown and focused), `overtaken` (no verdict: show and focus nothing), `moved` or `refused` (a submit before the last step acts as `next()`: `moved` when it changed the step, `refused` when there is nowhere to go), `busy` or `cancelled`. Treat `overtaken` as "ask again", never as a failed field.

## Wizard steps

A form of several steps is a wizard. `next()` validates the current step and moves to the next active one (`refused` on the last), `back()` never validates, and `goTo(id)` refuses a skipped or unknown step, always allows going back and, going forward, follows `navigation`: `linear` needs the target visited and validates every step on the way, `free` reaches any active step. Submitting before the last step acts as `next()`, except under a single-step recipe (such as `card`, `split-screen` or `hero-background`), which shows every step on one page and submits them all from any step. After a `moved` outcome both renderers focus the new step's container (a labelled group with `tabindex="-1"` only while it holds focus); a failed Next focuses the first invalid field. A step the answers skip is passed over by `next` and `back`, and its values are kept but not submitted. A reset returns the form to its first step with an idle submission and fires no step trigger; a submission whose values were already captured (`submitting`) is committed, runs to its end and publishes its outcome after the reset.

## Runtime state

A runtime's snapshot is `{ submission, current, navigating, steps }`. `submission` is `{ status, failures, submitCount }`, where `status` is `idle`, `validating`, `submitting`, `success` or `error`; disable a submit button on `isSubmissionBusy(status)`, which is true while `validating` or `submitting`. Each step is `{ id, title?, skipped, visited, complete, invalid, reachable }`, with the title as authored: the engine does not translate it. A renderer exposes the commands its own way (`useFormWizard()` in React, `FormController.wizard` in Radiant).

A successful submission goes to a submit action's `redirectUrl` through the runtime's `navigate`, which is `defaultNavigate` when none is given: `location.assign(url)`, and nothing on a server.

A renderer of its own adds the CSRF token to a native post with `csrfFieldFor(policy, { method, action })` from `@schema-engine/forms/csrf`: the `{ name, value }` of the hidden input, or `undefined` unless the method is `post`, the action is same-origin and the policy has a `field` and a token. Pass the method and action the submission uses, which a submit button's `formmethod` or `formaction` can change.
