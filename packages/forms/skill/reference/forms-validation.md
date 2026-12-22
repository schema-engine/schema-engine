# Validation and issues

Writing rules, reading what a check found, and putting it into words. Timing (`validationMode`) is in `forms.md`; the issue and the formatter are defined in the router (`SKILL.md`).

## Rules

A rule is an object in an element's `rules`. Every rule takes `message` (the fallback text), `id` (the author's stable name, which becomes the issue's `ruleId`, unique among the rules of one element) and `severity` (`error`, the default, or `warning`). The built-in types are `required`, `minLength`, `maxLength`, `min`, `max`, `step` (`value` above 0, `base` 0 when absent), `minItems`, `maxItems`, `pattern`, `email`, `phone`, `url`, `uuid`, `ipv4`, `ipv6`, `cidr`, `jwt`, `hash`, `base64`, `cuid`, `cuid2`, `ulid`, `hex`, `datetime`, `date`, `time`, `minDate`, `maxDate`, plus `async` (asks an endpoint, through the engine's `fetch`) and `relate` (compares with another field). The property is `rules`, not `validation`. The `value` of `minLength`, `maxLength`, `minItems` and `maxItems` is a whole number of 0 or more, and `precision` a whole number of -1 or more. `minDate` and `maxDate` hold an ISO date on or after (on or before) today moved by `offset` (a whole number, at most 100000 either way, negative for the past, 0 when absent) `unit`s (`days`, the default, `months` or `years`; a day past the end of the month it lands in is clamped to its last day, so 29 February minus 18 years is 28 February). Today is the date in the rule's `timeZone` (an IANA name, UTC when absent), never the runtime's own zone, so a browser and a server agree; an unknown `timeZone` is `forms/invalid-time-zone`. A value that is not an ISO date passes them, for the `date` rule to report. Their issue's `params` are `{ min }` or `{ max }`, the ISO date of the bound, with `offset` and `unit`. Every regular expression in a form config is read in Unicode mode (the `u` flag), as masked-input `definitions` are: the `value` of `pattern`, the `pattern` of `email` and the `protocol` and `hostname` of `url`, so `^\p{L}+$` takes `Müller` and `.` matches an emoji whole. A source that compiles only without the flag (`\-` outside a class, `\_`, `\@`, a lone `]` or `{`) is `forms/invalid-pattern` at that option; drop the needless escape or put the punctuation in a class (`[-]`).

Each built-in rule has a Zod Mini schema and the type inferred from it, named after its `$type`: `RequiredRuleSchema` (`RequiredRule`), `MinLengthRuleSchema`, `MaxLengthRuleSchema`, `MinRuleSchema`, `MaxRuleSchema`, `StepRuleSchema`, `MinItemsRuleSchema`, `MaxItemsRuleSchema`, `PatternRuleSchema`, `EmailRuleSchema`, `PhoneRuleSchema`, `UrlRuleSchema`, `UuidRuleSchema`, `Ipv4RuleSchema`, `Ipv6RuleSchema`, `CidrRuleSchema`, `JwtRuleSchema`, `HashRuleSchema`, `Base64RuleSchema`, `CuidRuleSchema`, `Cuid2RuleSchema`, `UlidRuleSchema`, `HexRuleSchema`, `DateTimeRuleSchema` (`datetime`), `DateRuleSchema`, `MinDateRuleSchema`, `MaxDateRuleSchema`, `TimeRuleSchema`, `AsyncRuleSchema` and `RelateRuleSchema`. `ValidationRuleSchema` is their union, and `BaseValidationRuleSchema` the loose shape an element's `rules` accepts: the `$type`, the keys every rule has, and any other key, which the rule's registration checks. `ValidationPresets` builds rules in code, by what they check: `ValidationPresets.string.required(message)`, `.number.min(value, message)`, `.relate.matches(field, message)`, and the `boolean`, `array`, `network`, `date` and `custom` groups.

The config in `forms.md` has a `required` rule with an `id`, an `email` rule with a `message` and a `warning` rule.

A rule reports one issue however many checks its schema runs. A `warning` goes to `warnings`, has the shape of an error and never changes `isValid`, `validate` or `checkValidity`. A custom rule is a registration passed as `validations` (`$type`, `schema`, `metadata`, `category`, `handler`). The handler returns the Zod Mini schema that checks the value; the issue's `type` is the rule's type and its `message` is the one the author wrote on the rule. The last `$type` wins, so a registration can replace a built-in rule. An element that extends `BaseFieldSchema` accepts a rule of any registered `$type` in its `rules`: the engine checks the rule against the registration's `schema` when it validates the form, and rejects a `$type` nothing registers, so there is nothing to widen. The registration's `schema` owns the rule's options, so one that replaces a built-in decides that rule's options, and the JSON Schema export lists each registered rule with them when its schema is Zod (by its `type` only otherwise).

A registry of rules outside an engine is built with `createValidationRegistry(registrations, { fetch? })`, which holds only what you pass, or `createDefaultValidationRegistry(extra?, { fetch? })`, the built-in rules followed by yours; `engine.validations` returns the engine's. Besides the registry methods it has `check(rule)`, which returns `{ ok: true, rule }` with the rule as its registration parses it, or `{ ok: false, issues }`, and `createSchema(rule, scope)`, which builds the schema of one rule and throws a `ValidationRuleError` (`ruleType`, and the handler's own error as `cause`) for an unregistered `$type` or a handler that throws. A handler receives `values`, `fieldPath`, `resolve(fieldRef)` (a bare name is a sibling, a dotted name is absolute, `$.name` is anchored at the root), `debounceScope`, `signal` (optional: it aborts when a newer check of the same field replaces this one, when the form resets and when the runtime unmounts, and a scope built by hand has none), `falseIsUnanswered` (set when the field's element counts `false` as no answer, as `checkbox` and `switch` do through their registration's `falseIsUnanswered`, so `required` refuses `false` there and nowhere else) and the registry's `fetch`, which is already bound to `signal`, so a handler that makes its requests through it ends them with no code of its own; `createValidationContext({ values?, fieldPath?, debounceScope?, falseIsUnanswered?, signal? })` builds the scope `createSchema` takes, and an empty one resolves every reference to `undefined`. `getValidationRulesForElement(element, registry)` is an element's rules plus the `defaultFor` rules registered for its `$type` and, on a list container, the `minItems` and `maxItems` rules of its attributes (the hard bound: a blocking rule of the same `$type` that is equal or tighter stands in for it, a looser one leaves it in place with a console warning, and a `warning` rule runs in addition), and `isFieldRequired(rules)` is whether one of them is a blocking `required` rule (one with `severity: 'warning'` is not: the submission schema keeps the key optional, a `require` constraint still adds the blocking rule, and renderers show no required marker or `aria-required`). A registration's `derivedRules(config)` returns the `DerivedRule`s (`{ rule, attribute, heldBy }`) an element derives from its own keys, which `validateForm` merges into its `rules` by the same hard-bound rule (`mergeDerivedRules`): `number` and `slider` derive `min`, `max` and `step` (the steps from `min`, else a `number`'s numeric `defaultValue`, else 0), and `input-otp` its complete-code rule. A `min`, `max` or `step` rule passes an optional field left blank. `validateForm` reports a lower bound above its upper one (`min`/`max`, `minLength`/`maxLength`, `minItems`/`maxItems`, `minSize`/`maxSize`) at the lower bound. A rule's schema throws `ValidationSuperseded` when a later check replaced the one that started it, and `ValidationUnavailable` when the service it asks could not answer: neither is a verdict on the value, so treat the field as not yet checked.

A custom rule that asks a service builds its `handler` with `createAsyncRuleHandler(check, options?)`, which shares the built-in `async` rule's debounce, overtaken handling and answer cache. An answer belongs to one form: a runtime keeps it until `reset`, each `validateFormValues` call starts with none (calls given one `debounceScope` share no answer either, but a newer one leaves the older's debounced field `superseded`, so a server makes a scope per request), and a context built with `createValidationContext()` starts empty unless given `answerCache`. `check(value, { rule, fetch, signal, dependsOn })` answers `true`, `false` or `{ valid, message?, params? }`, and throws `ValidationUnavailable` when the service cannot answer. `fetch` is bound to `signal`, which aborts when the check is overtaken, so make the request through `fetch`. `options` are `debounce` (ms), `cacheTTL` (ms), `disableCache` and `onUnavailable`: `'block'` (the default) fails the submission when the check throws `ValidationUnavailable`, and `'pass'` lets the value through, never caching the pass, for a live check the server repeats on submit. An empty value passes without a call. A check that reads another field declares it in the registration's `dependsOn` and reads it from the context's `dependsOn`, the current value of each declared reference by its authored name: the only way it reads a field, and what the cache key holds besides the rule and the value. `check` is called when a dependency is empty, so it decides what that means (the built-in `async` rule skips the request); encode anything put in a URL with `URLSearchParams`. A rule, value or dependency that is not plain JSON data (a `Set`, `File`, `Date`, `NaN`, `BigInt`) makes the check always ask, with no cache; `debounce` still waits, and shares a request only for the very same object. The built-in `async` rule sends JSON, where a `File` is `{}` (a `GET` query leaves it out), so a check of a file's contents is a custom rule. `params` on a refusal reach the issue after the registration's own `params`, so a formatter can localize by `$type` and `params.reason`; the text reaches it only through the registration's `message` hook.

```ts title="forms/custom-rule.ts"
import * as z from 'zod/mini';
import { createFormEngine, defineInput, BaseFieldSchema, type ValidationRegistration } from '@schema-engine/forms';

type PostalCodeRule = { $type: 'postalCode'; message?: string };

export const postalCode: ValidationRegistration<PostalCodeRule> = {
	$type: 'postalCode',
	schema: z.looseObject({ $type: z.literal('postalCode') }),
	metadata: { name: 'Postal code' },
	category: 'string',
	handler: () => z.string().check(z.regex(/^\d{5}(?:-\d{4})?$/)),
};

const addressTextRegistration = defineInput({
	$type: 'text',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('text') }),
	metadata: { name: 'Text', category: 'input' },
	value: () => z.string(),
	render: () => null,
});

export const addressEngine = createFormEngine({ elements: [addressTextRegistration], validations: [postalCode] });

export const addressForm = addressEngine.defineForm({
	id: 'address',
	steps: [
		{
			id: 'main',
			title: 'Address',
			elements: [
				{ $type: 'text', name: 'postalCode', rules: [{ $type: 'postalCode', message: 'Enter a postal code' }] },
			],
		},
	],
});
```

## What an issue says

`type` names the problem for a program: a rule's type (`minLength`), a native flag (`typeMismatch`) or the server's code. `source` is `validation`, `native` or `server`. `ruleId` is the rule's `id`. `params` are the serializable numbers and names a text is built from (`{ minLength: 3 }`, under the constraint's own name). `message` is the author's, the server's or the control's text, and may be absent: the schema library's generic text is never used.

These fields are those of a field's validation issue. An issue about the form config (what `engine.safeValidateForm` returns, a `FormValidationError`) is another shape: `path`, `message`, `code` and `params`. The registry's issues carry a namespaced `code` (`registry/unregistered-type` with `params.received`, `registry/not-accepted` with `expected` and `received`, `registry/not-an-object`, `registry/missing-type`, `registry/duplicate-identity` with `received` for a repeated action id), and forms' own a `forms/` code with the offending data, typed per code by `FormConfigIssueParams` (`forms/digit-segment` with `{ segment, name }`, `forms/duplicate-step-id` with `{ id }`, and so on), and a grid, appearance or recipe view issue that `@schema-engine/layout` finds a `layout/` code typed by `LayoutIssueParams` (`layout/unknown-area` with `{ slot, area, areas }`).

An error at a path is the issue to show plus `all`, a never-empty list in this order: what the server said, then each failing rule in authored order, then what the platform's own control reports. Errors are never inherited: an error on `contacts` is not an error on `contacts.0.email`. The form's own error is at `FORM_ROOT`.

## Native facts

A native control (`input`, `select`, `textarea`) also reports its own `validity` to the container as a fact of the path (`valueMissing`, `typeMismatch`, `patternMismatch`, `tooShort`, `tooLong`, `rangeUnderflow`, `rangeOverflow`, `stepMismatch`, `badInput`, and `customError` for a control a script made invalid with `setCustomValidity`), with the constraint as `params`. A fact is tied to the value it described, is dropped when that value changes, follows its row, and is counted by `validate` and `checkValidity`. A rule's error wins the display when both fail. How a control contributes one, or none, is in `forms-react-widgets.md` and `forms-radiant-widgets.md`.

A field's `value` declaration runs after its rules, once none reports an error, and not on an optional empty value: a refusal is the issue `{ type: 'valueMismatch', params? }` (a list reports the issues of its first 50 rows with an error, then one `{ type: 'rowsNotReported', params: { count } }` at the list, and a list past its `maxItems` reports its own rule alone), with no `message` (the formatter words it by `type` and a refinement's `params`), so a refinement in `value` shows on the field like a rule. Outside a container, `validateFormValues({ steps, values, registry, debounceScope, names?, exactNames? })` resolves to `{ issues, failures, superseded, skipped }` (`skipped` lists the paths of rows it did not read or report, past a list's `maxItems` or past its 50 rows with an error), each keyed by dotted path: a container and a row inside it are separate keys, `names` limits the check to those paths and what is below them, and a path that takes no part is not checked. `resolveParticipation(steps, values)` is that rule on its own: `excluded` (the paths that take no part, each with everything below it), `skippedSteps` and `fields`, the `{ hidden, disabled, required }` of each path a constraint or `disabled` touches. `foldFieldParticipation(fields, path)` folds the ancestors of a path into its own entry.

`issueText(issue, path, formatIssue)` from `@schema-engine/forms/state-container` is the text to show for an issue: what the formatter says, else the issue's own `message`, else `undefined`, never the rule type.

## Words and translation

The formatter is one function, `FormIssueFormatter = (issue, { path }) => string`. `ruleId` picks the text of one rule, `type` the text of a kind of rule, and `params` fill its numbers. Return an empty string when you have nothing to say and the issue's own `message` is shown. The same formatter words submission failures, with `FORM_ROOT` as the path. It is set once on the engine, and a renderer (`FormRenderer` in React, the instance in Radiant) may override it for one form.

```ts title="forms/format-issue.ts"
import { createFormEngine } from '@schema-engine/forms';
import type { FormIssueFormatter } from '@schema-engine/forms/state-container';
import { textRegistration } from './engine';

type Text = (params: Readonly<Record<string, unknown>>) => string;

const byRuleId: Record<string, Text> = {
	'name-required': () => 'Tell us your name',
};

const byType: Record<string, Text> = {
	required: () => 'This field is required',
	minLength: ({ minLength }) => `Use at least ${String(minLength)} characters`,
	taken: () => 'Already taken',
};

export const formatIssue: FormIssueFormatter = (issue) => {
	const ruleId = issue.source === 'submission' ? undefined : issue.ruleId;
	const text = byRuleId[ruleId ?? ''] ?? byType[issue.type];
	return text?.(issue.params ?? {}) ?? '';
};

export const localizedEngine = createFormEngine({ elements: [textRegistration], formatIssue });
```

A field can be `invalid` with no text to show, when nothing says what is wrong in words, so a widget marks itself invalid from the flag and not from the text.
