# Form Engine Validation System

The Form Engine validation system provides a flexible, extensible way to define and execute validation rules for form fields. It builds first-party validators with [Zod Mini](https://zod.dev/) and follows a registry pattern for maximum flexibility.

Runtime diagnostics are plain `console` messages tagged `[schema-engine/forms]`. They never carry
field values, submissions, saved drafts or analytics event data. See "Logging" in [CONTEXT.md](../../../../../CONTEXT.md).

## Table of Contents

- [Core Concepts](#core-concepts)
- [Quick Start](#quick-start)
- [Validation Registry](#validation-registry)
- [Built-in Validation Types](#built-in-validation-types)
- [Custom Validations](#custom-validations)
- [Utility Functions](#utility-functions)
- [Advanced Usage](#advanced-usage)
- [API Reference](#api-reference)

## Core Concepts

### Validation Rules

Validation rules are plain JavaScript objects that describe how to validate a field value:

```typescript
{ $type: 'required', message: 'This field is required' }

{ $type: 'email', message: 'Please enter a valid email' }

{ $type: 'minLength', value: 3, message: 'Must be at least 3 characters' }
```

Every rule may also carry an `id` and a `severity`:

```typescript
{ $type: 'minLength', value: 8, id: 'password-strength', severity: 'warning', message: 'Weak password' }
```

`message` is the fallback text. `id` is the stable name a translation is keyed to, so two `pattern` rules stay
apart. A rule with `severity: 'warning'` reports advice: it never makes the form invalid. A failed rule is
reported as an issue with its `type`, `ruleId`, `params` and `message` (only the text the author wrote). A registration declares the `params` of its rule with `params(rule)`, named like the native constraint (`{ minLength: 8 }` here); `async` and `relate` declare none, so their configuration (url, headers, field list) never reaches a snapshot or a formatter.

### ValidationRegistry

The `ValidationRegistry` is the central hub that:

- Stores all validation type implementations in a read-only registry from `@schema-engine/registry`
- Converts validation rules into Zod Mini schemas
- Derives the per-field-type default rules (`defaultFor`) once, when it is built

Rules are registered when the registry is built, never afterwards: it has no `register`, `unregister` or `clear`.
Custom rules reach an engine through `createFormEngine({ validations: [...] })`.

### Rule-to-Schema Generation

The system automatically converts validation rules into Zod Mini schemas:

```typescript
import {
	createDefaultValidationRegistry,
	createValidationContext,
	createZodSchemaFromRules,
} from '@schema-engine/forms';

const registry = createDefaultValidationRegistry();
const rules = [{ $type: 'required' }, { $type: 'email' }, { $type: 'minLength', value: 5 }];

const schema = createZodSchemaFromRules(rules, createValidationContext({ values, fieldPath: 'email' }), registry);
```

Every schema is built against a [validation context](#cross-field-validation),
which is how a rule reads fields other than the one under test.

## Quick Start

### Basic Usage

```typescript
import {
	createDefaultValidationRegistry,
	createValidationContext,
	createZodSchemaFromRules,
	ValidationPresets,
} from '@schema-engine/forms';

const registry = createDefaultValidationRegistry();

const emailRules = [
	ValidationPresets.string.required('Email is required'),
	ValidationPresets.string.email('Invalid email format'),
];

const schema = createZodSchemaFromRules(emailRules, createValidationContext(), registry);

const result = schema.safeParse('user@example.com');
if (result.success) {
	showValidationResult(result.data);
} else {
	showValidationErrors(result.error.issues);
}
```

### In Form Configurations

```typescript
const formConfig = {
	elements: [
		{
			id: 'input',
			name: 'email',
			label: 'Email Address',
			rules: [{ $type: 'required' }, { $type: 'email' }],
		},
		{
			id: 'input',
			name: 'age',
			label: 'Age',
			rules: [{ $type: 'required' }, { $type: 'min', value: 18 }, { $type: 'max', value: 120 }],
		},
	],
};
```

## Validation Registry

### Engine registry

Each `FormEngine` owns a `ValidationRegistry`, built from the built-in handlers, the `validations` of the winning elements and `createFormEngine({ validations })`, in that order. A later registration of the same `$type` replaces the earlier one without a warning. Elements contribute in the element registry's order: a replaced `$type` keeps its first position, so for elements [A1, B, A2] where all declare the same validation `$type`, B's validation wins. Create a standalone copy with `createDefaultValidationRegistry()` when you are not building an engine:

```typescript
import { createDefaultValidationRegistry } from '@schema-engine/forms';

const registry = createDefaultValidationRegistry();

const registeredTypes = registry.keys();

const stringValidations = registry.getByCategory('string');
const numberValidations = registry.getByCategory('number');
```

### Creating Custom Instances

`createDefaultValidationRegistry(extra)` adds registrations after the built-in ones, so an extra registration with a built-in `$type` overrides it. `createValidationRegistry(list)` builds a registry from exactly the list you give it:

```typescript
import { createDefaultValidationRegistry, createValidationRegistry } from '@schema-engine/forms';
import * as z from 'zod/mini';

const postalCode = {
	$type: 'postalCode',
	schema: z.object({ $type: z.literal('postalCode'), message: z.optional(z.string()) }),
	metadata: { name: 'Postal code' },
	category: 'string',
	handler: (rule: { $type: 'postalCode'; message?: string }) =>
		z.string().check(z.regex(/^\d{5}$/, rule.message || 'Invalid postal code')),
} as const;

const withBuiltIns = createDefaultValidationRegistry([postalCode]);
const only = createValidationRegistry([postalCode]);
```

## Built-in Validation Types

### String Validations

| Type        | Parameters                                     | Description                                                                                                                | Zod Mini implementation                                              |
| ----------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `required`  | `message?`                                     | Field is required; text of only whitespace and invisible characters is empty, and `false` on a `falseIsUnanswered` element | `z.refine(...)`                                                      |
| `email`     | `pattern?: string, message?`                   | Valid email address, optionally restricted by a regex                                                                      | `z.email(...).check(z.regex(...))`                                   |
| `minLength` | `value: int >= 0, trim?: boolean, message?`    | Minimum string length, without the whitespace and invisible characters at either end when `trim` is set                    | `z.string().check(z.minLength(...))`, or `z.refine(...)` with `trim` |
| `maxLength` | `value: int >= 0, trim?: boolean, message?`    | Maximum string length, without the whitespace and invisible characters at either end when `trim` is set                    | `z.string().check(z.maxLength(...))`, or `z.refine(...)` with `trim` |
| `pattern`   | `value: string, message?`                      | Regex pattern match                                                                                                        | `z.string().check(z.regex(...))`                                     |
| `url`       | `protocol?: regex, hostname?: regex, message?` | URL matching the optional protocol and hostname regexes                                                                    | `z.url({ protocol, hostname })`                                      |
| `uuid`      | `version?: v1-v5, message?`                    | UUID, optionally restricted to a version                                                                                   | `z.uuid({ version })`                                                |

Every regular expression in a form config is read in Unicode mode (the `u` flag), as masked-input `definitions` are. The four rule options that hold one, `email` `pattern`, `pattern` `value` and `url` `protocol` and `hostname`, are checked by the config check and compiled by the handler through one function (`configRegExp` in `lib/config-regexp.ts`), which the masked-input `definitions` use too, so a source the check accepts is the source the rule runs. `^\p{L}+$` takes `Müller` and refuses the text `p{L}`, and `.` matches an astral character whole. A source that compiles only without the flag, such as `\-` outside a class, `\_`, `\@`, or a lone `]` or `{`, is refused by `validateForm` with `forms/invalid-pattern` at the option, never thrown when a value is checked. The engine writes none of these options to a native `pattern` attribute or into the submission's JSON Schema; a rule handler converted with `z.toJSONSchema` writes the source as a JSON Schema `pattern`, which JSON Schema validators such as Ajv read in Unicode mode too.

### Number Validations

| Type   | Parameters                                   | Description                                                                                     | Zod Mini implementation                |
| ------ | -------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------- |
| `min`  | `value: number, message?`                    | Minimum value                                                                                   | `z.number().check(z.gte(...))`         |
| `max`  | `value: number, message?`                    | Maximum value                                                                                   | `z.number().check(z.lte(...))`         |
| `step` | `value: number > 0, base?: number, message?` | A whole number of `value`s from `base` (0 when absent), allowing the rounding of a decimal step | `z.number().check(z.refine(isOnStep))` |

The number rules are format rules: they pass an optional field left blank, as HTML skips the range and step checks of an empty number input.

An element's registration can derive rules from its own keys (`derivedRules`, returning `DerivedRule`s): `validateForm` merges them into its `rules` by `mergeDerivedRules`, the same hard-bound merge as a list's bounds below. `number` and `slider` derive `min`, `max` and `step` rules, the steps from `min`, else a `number`'s numeric `defaultValue`, else 0, with the step predicate their value schemas use; `input-otp` derives its complete-code `minLength`. `validateForm` also reports a lower bound above its upper one (`min`/`max`, `minLength`/`maxLength`, `minItems`/`maxItems`, `minSize`/`maxSize`) at the lower bound.

### Array Validations

| Type       | Parameters                  | Description                                       | Zod Mini implementation                           |
| ---------- | --------------------------- | ------------------------------------------------- | ------------------------------------------------- |
| `minItems` | `value: int >= 0, message?` | Minimum array length                              | `z.array(...).check(z.minLength(...))`            |
| `maxItems` | `value: int >= 0, message?` | Maximum array length; passes a list with no value | `z.nullish(z.array(...).check(z.maxLength(...)))` |

A list container (`containerKind: 'array'`, whatever its `$type`) checks its `minItems` and `maxItems` attributes as these rules: `getValidationRulesForElement` adds them beside the `defaultFor` rules (a `minItems` of `0` adds none), and the attribute is the hard bound. `mergeDerivedRules`, the one merge for rules an element derives from its attributes, decides: a blocking rule of the same `$type` that is equal or tighter stands in for the derived rule, with its own `message` and `id`, so the list reports one issue; a looser one cannot relax it, so the derived rule stays beside it and `logger.warn` names the element and the attribute, once per element; a `warning` rule never stands in for it and runs in addition. The submission schema reads the same rules, so it holds a list to the bound validation does. A list with no rows, an empty array or no value, gives no field inside it a path, so a `required` rule inside a row reports nothing, and the list's own rules report at the list.

### Network & Format Validations

| Type     | Parameters                     | Description                            | Zod Mini implementation               |
| -------- | ------------------------------ | -------------------------------------- | ------------------------------------- |
| `ipv4`   | `message?`                     | IPv4 address validation                | `z.ipv4(message)`                     |
| `ipv6`   | `message?`                     | IPv6 address validation with zones     | `z.ipv6(message)` plus zone check     |
| `cidr`   | `version?: v4 or v6, message?` | IPv4 or IPv6 CIDR validation           | `z.cidrv4(...)` or `z.cidrv6(...)`    |
| `phone`  | `message?`                     | E.164 phone number, separators ignored | `z.regex` (E.164 with ` ().-`)        |
| `jwt`    | `alg?: string, message?`       | JWT token validation                   | `z.jwt(...)`                          |
| `hash`   | `algorithm: string, message?`  | Hash validation                        | `z.hash(...)`                         |
| `base64` | `urlSafe?: boolean, message?`  | Base64 encoding validation             | `z.base64(...)` or `z.base64url(...)` |
| `cuid`   | `message?`                     | CUID validation                        | `z.cuid(...)`                         |
| `cuid2`  | `message?`                     | CUID2 validation                       | `z.cuid2(...)`                        |
| `ulid`   | `message?`                     | ULID validation                        | `z.ulid(...)`                         |
| `hex`    | `message?`                     | Hexadecimal string validation          | `z.hex(...)`                          |

### Date & Time Validations

| Type       | Parameters                                                                   | Description                                            |
| ---------- | ---------------------------------------------------------------------------- | ------------------------------------------------------ |
| `datetime` | `precision?: int >= -1, offset?, local?, message?`                           | ISO datetime validation                                |
| `date`     | `message?`                                                                   | Date validation                                        |
| `time`     | `precision?: int >= -1, message?`                                            | Time validation                                        |
| `minDate`  | `offset?: int, unit?: days, months or years, timeZone?: IANA name, message?` | ISO date on or after today, moved by `offset` `unit`s  |
| `maxDate`  | `offset?: int, unit?: days, months or years, timeZone?: IANA name, message?` | ISO date on or before today, moved by `offset` `unit`s |

`minDate` and `maxDate` (in `date-bounds.ts`) bound a date by today, so a config stays valid over time: `{ $type: 'maxDate', offset: -1 }` is a date in the past, `{ $type: 'minDate', offset: 1 }` from tomorrow, and `{ $type: 'maxDate', offset: -18, unit: 'years' }` at least 18 years ago. `offset` is 0 and `unit` is `days` when absent, at most 100000 `unit`s either way, and both bounds are inclusive, like the native `min` and `max` of a date input. Today is the calendar date in `timeZone` (UTC when absent), read from the clock at each check and never in the runtime's own zone, so the browser and the server agree; a `timeZone` the runtime does not know fails the rule's schema with `forms/invalid-time-zone`. A month or year offset clamps the day to the last of the month it lands in (29 February minus 18 years is 28 February), so someone born on 29 February turns 18 on 1 March of a common year. They are `date` category rules, so an empty value passes, and a value that is not an ISO date (`YYYY-MM-DD`) passes too: the `date` rule reports it, which the React registry's `date` element derives. Their issue's `params` name the bound as the native constraint does, `{ min }` or `{ max }` as an ISO date, beside the `offset` and `unit` that moved it: `{ max: '2008-06-15', offset: -18, unit: 'years' }`. A bound past the year 9999 or before the year 0 is written in the expanded form, `+012026-06-15`.

### Cross-Field Validation

| Type     | Parameters                                                                   | Description                       |
| -------- | ---------------------------------------------------------------------------- | --------------------------------- |
| `relate` | `fields: string[], assert, includeSelf?, as?, skipWhenIncomplete?, message?` | Compare a field with its siblings |

```typescript
{
  $type: 'relate',
  fields: ['password'],
  assert: 'allEqual',
  message: 'Passwords must match'
}
```

The assertion table and reference scoping are under
[Cross-Field Validation](#cross-field-validation-1) in Advanced Usage.

### Async Validation

| Type    | Parameters                                                                                                                                 | Description            |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| `async` | `url, method?, headers?, extraPayload?, expectedResponse?, dependencies?, debounce?: ms >= 0, cacheTTL?: ms >= 0, disableCache?, message?` | Server-side validation |

```typescript
{
  $type: 'async',
  url: '/api/validate-username',
  method: 'POST',
  dependencies: ['email'],
  message: 'Username is already taken'
}
```

An `async` rule sends `{ value, dependsOn?, ...extraPayload }` as a JSON body, or, for `GET`, as query parameters on its `url`: the entries of `formDataEntries`, the submit body's wire format (`value=ada`, `dependsOn.email=...`, a nested key dotted, a row of records indexed, a list of plain values as a repeated name, `true` as `on`; `false`, `null` and an empty object or array send nothing), replacing the parameters the URL already has under a payload key or a dotted name under one, even when that key sends nothing. A relative `url` stays relative and the fragment is dropped. `value` and `dependsOn` are the rule's own: `AsyncRuleSchema`, and so `validateForm` and the registry's `check`, refuses an `extraPayload` key that names either, or a dotted name under them (`dependsOn.email`), and the handler drops such a key from a rule that reaches `createSchema` unchecked, so the field's value and dependencies are always the ones sent.

An `async` rule makes its request through `context.fetch`, which `createSchema` sets to the registry's `fetch`: the engine's, with its [CSRF policy](../../csrf/README.md) applied, or the global one for a standalone registry (`createDefaultValidationRegistry(extra, { fetch })`). A server that validates configs it did not write keeps the rule from requesting the author's `url`: see [Server use](../../engine/README.md#server-use). Its answers are cached per `fetch`, keyed by the request (method, `url`, headers and payload), so a rule is never served an answer another `fetch` produced: an engine whose `fetch` refuses still calls it when another engine has answered the same request. The cache holds the endpoint's answer, not a verdict: a rule whose request was already answered reuses that answer, read by its own `expectedResponse`, `message` and `cacheTTL` (how long an answer stays fresh for it, 5 minutes when absent; `0` reads none). An answer is cached once the rule that requested it could read it.

The issue of an `async` rule has no `params`: its url, headers and dependencies never reach a snapshot. The text the endpoint answers with (`message` or `error`) is the issue's fallback `message`; it beats the rule's own `message`, which is the fallback only when the endpoint says nothing, because the endpoint knows the specific reason ("handle is taken") where the authored text is generic. An answer is a boolean, or an object whose `valid` (else `success`) is a boolean, or equals `expectedResponse` structurally (key order does not matter); anything else (`{}`, `null`, `"ok"`) is no answer and is treated as an outage. A non-ok response or a network failure is not an answer about the value: it throws `ValidationUnavailable`, which `validateFieldValue` reports as a `FormValidationFailure` (so `validate()` rejects and an automatic check logs it), and it is never cached. `relate` issues carry `params: { assert }`, the kind of assertion, and no field names.

## Custom Validations

### Phone Inputs

The core `phone` rule checks the E.164 shape (`+`, then 7 to 15 digits, the first not `0`) once spaces, dashes, dots and round brackets are left out, so `+49 30 1234567`, `+49-30-1234567` and `+49 (30) 1234567` pass and `49 30 1234567` does not. The value is not rewritten: it is stored and submitted as typed. The check is one regular expression, so the rule's schema converts to a JSON Schema `pattern`. It is the default rule of `phone-input` (`defaultFor: ['phone-input']`), so every `phone-input` checks it on the server and in the browser, with or without a widget, and requires an international number: a national number such as `030 1234567` is refused, whatever the element's `international` (display only) says. An optional field left empty passes; pair the field with `required` when a number is mandatory. A `phone` rule the element configures stands in for the default, so it reports once with its own `message`. A host's `phone` registration replaces the core one, its `defaultFor` included: the copy-in phone widgets register one that checks a complete number with `libphonenumber-js` and keeps `defaultFor: ['phone-input']`, so that one runs alone, and a replacement without `defaultFor` gives `phone-input` no default rule. `rules: []` on the element does not remove a default rule: it lists no rules of its own, and the default is added beside them. To keep a number from blocking, write a `phone` rule with `severity: 'warning'`, which takes the default's place. The forms package does not depend on a phone-number library and holds no region list: `defaultCountry` is an open string that only the widget reads.

Format rules skip an empty value. A rule of the `string`, `date` or `number` category (`email`, `url`, `pattern`, `minLength`, `phone`, `min`, `max`, `step`, and a consumer's registrations in those categories) passes `undefined`, `null` and `''`, so an optional field can be left blank; `required` is the rule that rejects it, and it reports alone for an empty value. Text of only whitespace and invisible characters is empty to `required` (`isBlank` in `empty.ts`: text that `trimInvisible` reduces to `''`, as it holds only Unicode `White_Space` and `Default_Ignorable_Code_Point` characters, such as a zero-width space or joiner, a byte order mark or a soft hyphen), so on a required field format rules skip it too and report nothing beside `required`, whatever the authored order. That includes a field a `require` constraint makes required. On a field without `required`, format rules check it, and `minLength` and `maxLength` count its spaces unless the rule sets `trim` (off by default, since spaces count in a password), so a trimming `minLength` rejects ten spaces. `trim` drops the same characters at either end with `trimInvisible`: a character inside the text stays, such as the joiner of an emoji sequence, and so do the variation selectors and emoji tags that end the last visible character (`❤️`). No rule changes the submitted value. `createZodSchemaFromRules` wraps those rules, re-raising a filled value's issues unchanged. Rules of other categories (`minItems`, `async`, `relate`) are not wrapped, so `async` and `relate` still check such text.

`relate` emptiness assertions, constraint `is_empty` and `is_not_empty`, and async validation skips share one definition of empty: `undefined`, `null`, `''`, `[]` and an empty plain object `{}` (an `Object.prototype` or null-prototype record with no own key; a `Date`, a `File` or a class instance is a value). The submission schema does not read it: there `''` and `null` are the empty values any optional leaf may hold, and an empty list or object is a value its value schema checks. The `required` rule, and the format rules of a required field, use the same definition and add text of only whitespace and invisible characters, and `false` where the field's element counts it as no answer: its registration sets `falseIsUnanswered` beside `value`, as `checkbox` and `switch` do, so a required checkbox or switch must be ticked, as a native required checkbox must. The engine records the flag on the normalized element and value validation (`validateFieldValue`, which the container and `validateFormValues` use) passes it to the rule as `context.falseIsUnanswered`. `0` is present, and so is `false` on any other element (a yes or no input of your own answers `false`) and everywhere else. `validateForm` and `validateElement` reject a rule without a registered handler with a `FormValidationError` that identifies the field and rule type, at the path of that rule's `$type` (for example `['steps', 0, 'elements', 2, 'rules', 1, '$type']`), and options its registration refuses (a `pattern` that is not a Unicode-mode regular expression) at the key at fault.

After the rules, `validateFieldValue` checks the value against the element's value declaration (its registration's `value`, which the engine records on the normalized element), once no rule reported an error, so a value a rule refuses is reported once. An unset value (`undefined`, `null` or `''`) skips it unless the field is required, as in the submission schema. A refusal is the issue `{ type: 'valueMismatch', params?, severity: 'error' }` from the first issue the schema reports: a Zod refinement's `params` record is kept, and the schema's text is not, as it is the schema library's or the contract's and no author's, so the form's formatter words the issue. A declaration that throws is a `FormValidationFailure`, like a rule that could not run.

Debounced async rules share timers only within their caller-owned scope. Replacing a pending validation for the same rendered field path, method, endpoint, headers, and dependency/extra payload sends only the latest request. A replaced parse of the same value shares that request's answer and reads it by its own rule's options. A replaced parse of a different value throws `ValidationSuperseded`, because its value was never checked: it has no result, which is neither a pass nor an issue, so a superseded submit-time validation cannot pass and nothing is shown. `validateFieldValue` reports it as `superseded`, and the form state container drops that run's result and leaves the path pending only while its latest run is in flight. Different forms use separate scopes, and different field paths in one scope do not cancel each other.

### Registering Custom Validations

A validation registration has the shared registration shape (`$type`, `schema`, `metadata`) and the handler fields. `$type` is the `$type` authors write in `rules`, and `schema` is a Standard Schema for the rule object. Pass registrations to the engine:

```typescript
import * as z from 'zod/mini';
import { createFormEngine } from '@schema-engine/forms';

const creditCard = {
	$type: 'creditCard',
	schema: z.object({ $type: z.literal('creditCard'), message: z.optional(z.string()) }),
	metadata: { name: 'Credit card', description: 'A card number that passes the Luhn check.' },
	category: 'string',
	handler: (rule: { $type: 'creditCard'; message?: string }) =>
		z.string().check(
			z.refine((value) => {
				const digits = value.replace(/\D/g, '');
				if (digits.length < 13 || digits.length > 19) return false;

				let sum = 0;
				let isEven = false;

				for (let i = digits.length - 1; i >= 0; i--) {
					let digit = parseInt(digits[i]);
					if (isEven) {
						digit *= 2;
						if (digit > 9) digit -= 9;
					}
					sum += digit;
					isEven = !isEven;
				}

				return sum % 10 === 0;
			}, rule.message || 'Invalid credit card number'),
		),
} as const;

const engine = createFormEngine({ validations: [creditCard] });
```

`category` decides what the rule does with an empty value: a `string`, `date` or `number` rule, like `creditCard`, skips it as the format rules above do, and a rule of any other category (`boolean`, `array`, `generic`, `cross-field`) is checked against every value, empty ones included.

### Several Validations

`validations` takes a list. Later entries replace earlier ones with the same `$type`, and they replace validations that elements declare:

```typescript
const engine = createFormEngine({ validations: [postalCode, socialSecurity] });
```

## Utility Functions

### createZodSchemaFromRules

Converts an array of validation rules into a Zod Mini schema:

```typescript
import { createValidationContext, createZodSchemaFromRules } from '@schema-engine/forms';

const rules = [{ $type: 'required' }, { $type: 'minLength', value: 3 }, { $type: 'maxLength', value: 50 }];

const schema = createZodSchemaFromRules(rules, createValidationContext({ values, fieldPath: 'contacts.0.email' }));
```

The context is required. A caller with no form values — a unit test, or a schema
built before any value exists — passes `createValidationContext()`, which
resolves every reference to `undefined`. Making it explicit is deliberate:
omitting the form context used to be invisible, and a renderer that did so left
every cross-field rule silently passing.

### generateFormSchema

Generates a complete Zod Mini schema for an entire form:

```typescript
import { generateFormSchema } from '@schema-engine/forms';

const formElements = [
	{
		name: 'firstName',
		id: 'input',
		rules: [{ $type: 'required' }, { $type: 'minLength', value: 2 }],
	},
	{
		name: 'email',
		id: 'input',
		rules: [{ $type: 'required' }, { $type: 'email' }],
	},
	{
		name: 'age',
		id: 'number',
		rules: [{ $type: 'min', value: 18 }],
	},
];

const formSchema = generateFormSchema(formElements);

const result = formSchema.safeParse({
	firstName: 'John',
	email: 'john@example.com',
	age: 25,
});
```

## Advanced Usage

### Validation Presets

Use the exported `ValidationPresets` utility for convenient rule creation. A preset builds rule config only (its `$type`, the values you give it and your optional `message`); it adds no text of its own, so the application's language stays above the engine:

```typescript
import { ValidationPresets } from '@schema-engine/forms';

const rules = [
	ValidationPresets.string.required('Name is required'),
	ValidationPresets.string.minLength(2, 'Name too short'),
	ValidationPresets.string.maxLength(50, 'Name too long'),
	ValidationPresets.string.email('Invalid email'),
	ValidationPresets.string.pattern('^[A-Za-z\\s]+$', 'Letters only'),
];

const ageRules = [
	ValidationPresets.number.min(0, 'Age cannot be negative'),
	ValidationPresets.number.max(150, 'Age seems unrealistic'),
];

const tagsRules = [
	ValidationPresets.array.minItems(1, 'At least one tag required'),
	ValidationPresets.array.maxItems(10, 'Too many tags'),
];

const formatRules = [
	ValidationPresets.string.url('Invalid URL'),
	ValidationPresets.network.ipv4('Invalid IPv4 address'),
];

const usernameRules = [
	ValidationPresets.custom.async('/api/check-username', {
		method: 'POST',
		dependencies: ['email'],
		message: 'Username already taken',
	}),
];
```

IPv4 and IPv6 rules delegate address parsing to Zod Mini. IPv6 also keeps support for interface-scoped addresses such as `fe80::1%eth0`.

### Cross-Field Validation

Every handler receives a `ValidationContext` alongside its rule:

```typescript
import type { DebounceScope } from '@schema-engine/forms';

interface ValidationContext {
	/** Nested value tree for the whole form. */
	values: Record<string, unknown>;
	/** Rendered path of the field being validated, e.g. `contacts.0.email`. */
	fieldPath: string;
	/** Reads another field relative to this one. */
	resolve: (fieldRef: string) => unknown;
	/** Carries keyed debounce timers for the caller-owned scope. */
	debounceScope: DebounceScope;
	/** Whether the field's element counts `false` as no answer, as a checkbox does. */
	falseIsUnanswered?: boolean;
	/** Makes the requests of a rule: the engine's `fetch`, with its CSRF policy applied. */
	fetch: FormFetch;
}
```

Prefer `resolve` over reading `values` directly. It applies the same scoping
constraints use, so one authored name cannot mean two different fields:

| Reference         | Declared on        | Resolves to              |
| ----------------- | ------------------ | ------------------------ |
| `accountType`     | `email`            | `accountType`            |
| `accountType`     | `contacts.0.email` | `contacts.0.accountType` |
| `country`         | `address.street`   | `address.country`        |
| `billing.country` | `contacts.0.email` | `billing.country`        |
| `$.country`       | `contacts.0.email` | `country`                |

A bare name is a sibling; a name containing a dot is absolute from the form
root, and a name that starts with `$.` is anchored at the root, the one way a
field in a group or a row names a top-level field. The rule lives in `@schema-engine/forms` as `resolveFieldRef`
and is shared with constraints.

The array-row case is the reason the reference is scoped rather than literal: a
rule written once on `contacts.email` has to read _its own_ row's
`accountType`, not row zero's.

#### Async debounce ownership

Async validation debouncing is scoped to an owner rather than a registry. Create
one `DebounceScope` for each form or rendered field lifetime, then pass it to
each context used for that owner's validations. A shared scope can serve several
fields because the debounce key includes the rendered field path; separate forms
must use separate scopes.

```typescript
import { createDebounceScope, createValidationContext } from '@schema-engine/forms';

const debounceScope = createDebounceScope();
const context = createValidationContext({ values, fieldPath: 'email', debounceScope });
```

#### The `relate` rule

Most cross-field checks are one comparison over a list of referenced values, so
they share one rule rather than one registration each:

```typescript
{ $type: 'input', name: 'confirmPassword', inputType: 'password',
  rules: [{ $type: 'relate', fields: ['password'], assert: 'allEqual',
            message: 'Passwords must match' }] }
```

The declaring field's own value comes first in the list, then each entry of
`fields` in order.

| `assert`             | Holds when                                            |
| -------------------- | ----------------------------------------------------- |
| `allEqual`           | every value is the same                               |
| `allDifferent`       | no value repeats                                      |
| `ascending`          | each value is greater than or equal to the one before |
| `strictlyAscending`  | each value is greater than the one before             |
| `descending`         | each value is less than or equal to the one before    |
| `strictlyDescending` | each value is less than the one before                |
| `atLeastOne`         | at least one value is filled                          |
| `exactlyOne`         | exactly one value is filled                           |
| `allOrNone`          | all values are filled, or none are                    |

| Option               | Default  | Effect                                                                                                                                                         |
| -------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `includeSelf`        | `true`   | the declaring field's value participates, first. Turn it off for an assertion about a group the field merely belongs to.                                       |
| `as`                 | `'auto'` | comparison basis: `string`, `number`, `date` (compared as timestamps), `boolean`, or `auto` to compare values unchanged.                                       |
| `skipWhenIncomplete` | `true`   | stay quiet while any participating value is empty. Ignored by `atLeastOne`, `exactlyOne` and `allOrNone`, whose whole job is to fire on a partly filled group. |

The `string` and `date` bases coerce primitive values and `Date` instances.
Other objects stay unchanged for `string` comparisons and are treated as
invalid dates. Their custom `toString` methods are not called.

Because ordering reads left to right with the declaring field first, "this date
must be after that one" is `descending`:

```typescript
{ $type: 'date', name: 'endDate',
  rules: [{ $type: 'relate', fields: ['startDate'], assert: 'descending', as: 'date',
            message: 'End date must be after the start date' }] }
```

Inside an array, references stay in their row:

```typescript
{ $type: 'arrayElements', name: 'lines', elements: [
    { $type: 'number', name: 'quantity' },
    { $type: 'number', name: 'max',
      rules: [{ $type: 'relate', fields: ['quantity'], assert: 'descending', as: 'number',
                message: 'Max must be at least the quantity' }] },
] }
```

`ValidationPresets.relate` builds the common shapes, and each returns a plain
rule object so TypeScript authoring and JSON round-tripping agree:

```typescript
ValidationPresets.relate.matches('password', 'Passwords must match');
ValidationPresets.relate.after('startDate', 'End date must be after the start date');
ValidationPresets.relate.before('endDate');
ValidationPresets.relate.atLeastOneOf(['phone', 'email'], 'Give us a phone number or an email');
ValidationPresets.relate.mutuallyExclusive(['card', 'invoice']);
ValidationPresets.relate.allOrNone(['street', 'city', 'postcode']);
```

### Conditional Validation

Custom validators read other fields through the context:

```typescript
const conditionalRequired = {
	$type: 'conditionalRequired',
	schema: z.object({ $type: z.literal('conditionalRequired'), message: z.optional(z.string()) }),
	metadata: { name: 'Conditional required' },
	category: 'cross-field',
	handler: (rule: { $type: 'conditionalRequired'; message?: string }, context: ValidationContext) => {
		return z
			.string()
			.check(
				z.refine((value) => context.resolve('accountType') !== 'business' || value.length > 0, rule.message),
			);
	},
} as const;
```

Async validation resolves its `dependencies` the same way, so a dependency may
be a sibling (`accountType`), a nested field (`billing.country`), or a sibling
inside the declaring array row:

```typescript
const passwordConfirmRule = {
	$type: 'async',
	url: '/api/validate-password-match',
	method: 'POST',
	dependencies: ['password'],
	extraPayload: { field: 'confirmPassword' },
	expectedResponse: { valid: true },
	message: 'Passwords do not match',
};
```

Dependencies are sent to the endpoint under `dependsOn`, keyed by the reference
as authored.

#### Revalidation

A cross-field rule re-runs when a field it reads changes, not only when its own
field is validated. Correcting a password clears the "passwords must match"
error on the confirmation without the user going back to it.

A rule declares what it reads through `dependsOn` on its registration; `relate`
returns its `fields` and `async` returns its `dependencies`. `buildDependencyIndex`
inverts those into a change-to-dependents map over _rendered_ paths, so
`lines.0.max` depends on `lines.0.quantity` and not on every row's quantity.
A custom rule that reads other fields should declare `dependsOn` too, or nothing
will re-run it:

```typescript
const confirmPassword = {
	$type: 'confirmPassword',
	schema: z.object({ $type: z.literal('confirmPassword'), message: z.optional(z.string()) }),
	metadata: { name: 'Confirm password' },
	category: 'cross-field',
	dependsOn: () => ['password'],
	handler: (rule: { $type: 'confirmPassword'; message?: string }, context: ValidationContext) => …,
} as const;
```

Two deliberate limits:

- **Only direct dependents.** If `c` depends on `b` and `b` on `a`, changing `a`
  re-validates `b` and not `c`. Transitive expansion invites cycles, and every
  assertion reads values rather than another field's validity.
- **Errors surface only on a field the user has reached.** A dependent is
  re-validated when it has been touched, or on any dependent once the form has
  been submitted — `shouldSurfaceDependentError` is the single place that
  decides, so the two renderers cannot drift. Typing a password does not light
  up a confirmation nobody has visited.

## API Reference

### ValidationRegistry

`ValidationRegistry` extends the read-only `ReadOnlyRegistry` from `@schema-engine/registry`
(`kind`, `size`, `get`, `has`, `all`, `keys`) and has no `register`, `unregister` or `clear`.
Build one with `createValidationRegistry(list)` or `createDefaultValidationRegistry(extra?)`.

#### Methods

- `has(type: string): boolean` - Check if validation type exists
- `get(type: string): ValidationRegistration | undefined` - The registration for a type
- `keys()` - All registered type names, in first-registration order
- `createSchema(rule: ValidationRule, context: ValidationContext): z.ZodMiniType` - Create a Zod Mini schema from one rule. It throws a `ValidationRuleError` naming the type when no handler is registered or the handler throws; a rule is never skipped
- `check(rule): RuleCheck` - The rule as its registration parses it (`{ ok: true, rule }`), or the issues that make it unusable (`{ ok: false, issues }`: no registration, or options its schema refuses, such as a pattern that is not a Unicode-mode regular expression). A form config is validated with it
- `getByCategory(category: string): ValidationRegistration[]` - Get validations by category
- `getDefaultRulesForFieldType(fieldType: string): readonly BaseValidationRule[]` - The `defaultFor` rules for a field `$type`, derived at build and frozen. A replaced registration keeps the position its first registration had among a field type's defaults
- `getRuleDependencies(rule): readonly string[]` - The field references a rule's `dependsOn` reports

### ValidationPresets

`ValidationPresets` is a plain exported authoring helper, independent of any
`ValidationRegistry` instance. Import it from
`@schema-engine/forms` to build serializable rule objects.

### DebounceScope

`createDebounceScope()` from `@schema-engine/forms` creates keyed
async validation state. Keep the scope with the form or field that owns it and
pass it through `createValidationContext` (or the value-validation helpers, which
require it). `debounce(fn, delay, key, input)` replaces a pending call with the
same `key`: the replaced call shares the new call's outcome when `input` matches
and resolves `{ status: 'skipped' }` otherwise.

### ValidationRegistration

```typescript
interface ValidationRegistration extends BaseRegistration {
	/** The rule `$type` authors write in `rules`. */
	$type: string;
	/** Standard Schema for the rule object. */
	schema: StandardSchemaV1;
	metadata: { name: string; description?: string };
	category: 'string' | 'number' | 'array' | 'boolean' | 'date' | 'generic' | 'cross-field';
	handler: (rule: ValidationRule, context: ValidationContext) => z.ZodMiniType;
	/** Field references this rule reads, so renderers know when to re-run it. */
	dependsOn?: (rule: ValidationRule) => readonly string[];
	/** Field `$type` values that receive this rule when the author omitted it. */
	defaultFor?: readonly string[];
}
```

Everything that takes validations (`createFormEngine({ validations })`, an element's `validations`,
`createValidationRegistry`, `createDefaultValidationRegistry`) accepts `ValidationRegistrationConstraint`.
It erases the rule type, so a `ValidationRegistration<PostcodeRule>` is accepted as it is, and it requires
`handler` to return a Zod Mini schema. Its `metadata` is `{ name, description? }`, as a built-in rule's is, so a
registration that re-declares a built-in can copy the built-in's `metadata`.

### ValidationRule Types

All validation rules extend `BaseValidationRule`:

```typescript
interface BaseValidationRule {
	$type: string;
	message?: string;
	id?: string;
	severity?: 'error' | 'warning';
}
```

Specific rule types add their own properties (e.g., `value` for min/max rules, `url` for async rules).

An element that extends `BaseFieldSchema` accepts, in `rules`, an object with a `$type`, the fields every rule has and
whatever else the rule's registration describes (`BaseValidationRuleSchema`, loose): the registration owns the
rest, so a registration that replaces a built-in decides that rule's options. `ValidationRegistry.check(rule)` holds
each rule to it when `validateForm` and `validateElement` run: the `$type` must be registered (`Unknown validation
rule 'x'. ... Registered rules: ...`), the rule must satisfy the registration's `schema` (reported at the key at
fault, with the schema's defaults applied to the rule that is kept, and `$type`, `message`, `id` and `severity` kept whatever the schema strips) and the handler must build a schema for it. The
types of `rules` do not narrow to a registration: a typo in a rule's options type-checks and fails there. The JSON
Schema export (`generateFormConfigSchema`) lists each registered rule, built-in or custom, once as the
`validation-rule` definition the elements refer to, with its options when its schema is Zod and by its `$type` only
otherwise.

## Best Practices

### 1. Register Custom Validations and Use JSON-Serializable Rules

Form configurations must use plain JSON objects. For custom validation logic, pass it to the engine first:

```typescript
const companyEmail = {
	$type: 'companyEmail',
	schema: z.object({ $type: z.literal('companyEmail'), message: z.optional(z.string()) }),
	metadata: { name: 'Company email' },
	category: 'string',
	handler: () => z.email().check(z.endsWith('@company.com')),
} as const;

const engine = createFormEngine({ validations: [companyEmail] });

const field = {
	rules: [
		{ $type: 'required', message: 'Email is required' },
		{ $type: 'companyEmail', message: 'Must be a company email' },
	],
};
```

### 2. Use Meaningful Error Messages

Provide clear, user-friendly error messages:

```typescript
{ $type: 'minLength', value: 8, message: 'Password must be at least 8 characters' }
{ $type: 'email', message: 'Please enter a valid email address' }

{ $type: 'minLength', value: 8, message: 'Invalid' }
{ $type: 'email', message: 'Error' }
```

### 3. Leverage Presets for Common Patterns

Use presets to reduce boilerplate and improve consistency:

```typescript
const emailRules = [
	ValidationPresets.string.required('Email is required'),
	ValidationPresets.string.email('Please enter a valid email'),
];

const emailRules = [
	{ $type: 'required', message: 'Email is required' },
	{ $type: 'email', message: 'Please enter a valid email' },
];
```

### 4. Test Custom Validations

Always test custom validation logic thoroughly:

```typescript
describe('Custom postal-code validation', () => {
	it('validates postal codes correctly', () => {
		const rule = { $type: 'postalCode', message: 'Invalid postal code' };
		const schema = engine.validations.createSchema(rule, createValidationContext());

		expect(() => schema?.parse('28013')).not.toThrow();
		expect(() => schema?.parse('invalid')).toThrow();
	});
});
```

---

For more examples and advanced usage patterns, see the test files in the `test/schemas/validation/` directory.

The dependency index includes `require` constraint references as well as rule
`dependsOn` references. Changing a required condition revalidates the dependent
field after it has been touched or the form submitted, keeping its error and
required indicator in sync.
