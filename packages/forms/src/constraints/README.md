# Constraints

A constraint `{ field, operator, value, $type }` makes one element depend on the value of another. This folder evaluates
constraints. The schema is `ConstraintLogicSchema` in `schemas/base-field.ts`, and `validateForm` checks constraints in
`lib/validate-form/constraint-checks.ts`. `comparison.ts` holds the comparison operators and the number check that the
evaluator and the schema share. It stays apart from `schemas/base-field.ts`, so a bundle of the runtime or the state
container does not hold the schema of an authored form. The operators and their edge rules are on the
[Constraints](https://schema-engine.com/docs/forms/constraints) docs page.

## Which field `field` names

`resolveConstraintPath(field, fieldPath)` resolves `field` against the element that declares the constraint, at
`fieldPath`. It is `resolveFieldRef` from `lib/field-ref.ts`, which cross-field validation (`relate`) uses too:

- A bare name is a sibling, in the declaring element's parent: `country` on `address.city` is `address.country`, and on
  `contacts.0.email` it is `contacts.0.country`.
- A dotted name is a path from the form root: `billing.country` means the same field everywhere.
- A name that starts with `$.` is anchored at the root: `$.country` is the top-level `country` from inside a group or
  a row, which a bare name cannot reach. `validateForm` refuses a field name with a `$` segment.

`resolveConstraintPaths` lists the paths a set of constraints reads, for a renderer that subscribes to them.

## Evaluation

`evaluateConstraints({ constraints, values, fieldPath, baseRequired })` resolves each source in the value tree and
answers `{ shouldShow, shouldDisable, isRequired }`. `show` constraints are alternatives, any `hide` that holds wins,
`enable` disables while it does not hold (so several `enable` constraints must all hold), and `require` adds to
`baseRequired`. A permission (`show`) is satisfied by one constraint and every veto applies on its own, which is why
conditions on independent fields combine by "or" except for `enable`; the constraints docs page lists what can and
cannot be written on the target field, and the helper field that writes the rest. `evaluateResolvedConstraints` takes the
values already keyed by authored name. Renderers never call these: `resolveParticipation` in `engine/value-validation.ts`
does, and renderers read its result from the container.

`constraintHolds(condition, values, fieldPath?)` answers whether one condition holds, for a host that builds its own rule
on a form's answers. `condition` is a constraint without its `$type` (`ConstraintCondition`). It resolves `field` with
`resolveConstraintPath` and reads the value with `getValueAtPath`, so it decides exactly as the form does. It is the
only evaluator the package root exports.

Each operator has one meaning, items compare strictly (`1` is not `'1'`), and each `not_` operator is the exact
opposite of its positive one. No operator reads a one-item list as its item. The comparisons (`greater_than`,
`less_than`, `greater_than_or_equal`, `less_than_or_equal`) read only a number or text that reads as one, so none holds
for an empty field.

## Config checks

`validateForm` refuses a constraint value of the wrong kind for its operator (the schema), an operator that does not
read the kind of value the source field holds (a list of values, a list of records, text, a boolean, or a number, from its registration), and a
value the source field could never hold (its registration's `value` schema). A source where the form declares no field
is a warning, since a host may render a field the config does not declare; `validateForm(config, { strict: true })`
refuses it as an issue at the constraint's `field`.

The participation keys what an element's constraints decide by its `name`, else its `id` (`composeParticipationPath` in
`lib/field-scope.ts`), so a static element without a name follows its constraints through its `id`. An element with
constraints and neither is refused (`forms/constraints-without-key`), since they would never apply.
