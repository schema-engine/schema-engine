---
'@schema-engine/forms': minor
'@schema-engine/forms-radiant': minor
---

Show the server's message on a failed submission. A Problem Details `detail` (rate limited, form closed, consent required) never reached the `submission-alert`.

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
