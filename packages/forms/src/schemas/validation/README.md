# Validation

The validation rules of a form: the built-in rule schemas and handlers, the validation registry that turns a rule
object into a Zod Mini schema, and what the value checks share (what counts as empty, rules an element derives from
its attributes, cross-field dependencies).

The behaviour is documented once, on the docs site:

- [Validation](https://schema-engine.com/docs/forms/validation): the rules and their options, empty values,
  Unicode-mode regular expressions, date and list bounds, `relate` and `ValidationPresets`.
- [Custom and async rules](https://schema-engine.com/docs/forms/validation-custom): a registration, its `category`,
  `params`, `dependsOn` and `defaultFor`, the `async` rule, the validation context, the registry and testing a rule.

Runtime diagnostics are plain `console` messages tagged `[schema-engine/forms]`. They never carry field values,
submissions, saved drafts or analytics event data. See "Logging" in [CONTEXT.md](../../../../../CONTEXT.md).

## Files

| File                     | Holds                                                                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| `defaults.ts`            | The built-in registrations                                                                      |
| `validation-registry.ts` | `createValidationRegistry` and `createDefaultValidationRegistry`                                |
| `utils.ts`               | `createValidationContext`, the rules of an element and the schema built from a field's rules    |
| `empty.ts`               | `isEmpty` and `isBlank`, the one definition of empty that rules, `relate` and constraints read  |
| `date-bounds.ts`         | `minDate` and `maxDate`                                                                         |
| `relations.ts`           | `relate`                                                                                        |
| `async/`                 | The request, answer and cache of `async`, and `createAsyncRuleHandler` for a custom rule        |
| `dependencies.ts`        | Which fields to re-validate when another changes                                                |
| `presets.ts`             | `ValidationPresets`                                                                             |
| `errors.ts`              | `ValidationRuleError`, `ValidationUnavailable`, `ValidationSuperseded` and the failure of a run |

## The engine's registry

Each `FormEngine` owns one registry, built from the built-in registrations, the `validations` of the winning elements
and `createFormEngine({ validations })`, in that order. A later registration of a `$type` replaces an earlier one
without a warning. Elements contribute in the element registry's order, where a replaced `$type` keeps its first
position: for elements [A1, B, A2] that all declare one validation `$type`, B's wins. A replaced validation registration
also keeps its first position among a field type's `defaultFor` rules.

## Rules of one field

`getValidationRulesForElement` merges a field's authored `rules` with the `defaultFor` rules of its `$type` and the
rules its attributes derive (a list's `minItems` and `maxItems`, a registration's `derivedRules`). `mergeDerivedRules`
is the one merge: a derived rule is a hard bound, which an equal or tighter blocking rule of the same `$type` stands in
for and nothing loosens.

The schema of those rules is their intersection. A rule of the `string`, `date` or `number` category is wrapped so that
it passes an empty value. The element's `value` declaration checks the value after the rules, only when none of them
reported an error, so a refused value is reported once.

## Dependencies and debouncing

`buildDependencyIndex` inverts each rule's `dependsOn` and each `require` constraint into a map from a changed path to
the rendered paths to check again, one step only: a dependent of a dependent is not checked. `shouldSurfaceDependentError`
decides for both renderers whether that check shows its error.

A debounce is owned by the caller: `createDebounceScope()` makes the state, one per form or rendered field, and
`createValidationContext({ debounceScope })` hands it to the `async` rule. A pending call is replaced by a later one of
the same scope, field path and request, whatever the value. The replaced call shares the new call's outcome when the
value is the same, and resolves `skipped` when it differs. For a rule of `createAsyncRuleHandler` the dependencies count
with the value, so a changed one replaces the pending call, and a value with no exact key is the same only as itself.

The answers of the async rules are owned the same way, in a `Map` on the context (`answerCache`): the form state
container keeps one until a reset, `runValidationPlan` makes one for its run, so each `validateFormValues` call starts
empty, and `createValidationContext()` makes one unless given one. `validateFormValues` also keeps its debounced answers
apart from those of other calls given the same scope (`debounceApart`); contexts built by hand on one scope share them.

A check also has a signal, `context.signal`, which aborts when a newer recorded check of the same field replaces it while
it is still running, when the form resets and when the runtime unmounts; `createValidationContext({ signal })` sets it, and `createSchema` binds
`context.fetch` to it. A debounced call is given a signal of its own that aborts only when every call waiting for its
work has aborted, so a replaced check never ends a request that another check of the same value still waits for.
