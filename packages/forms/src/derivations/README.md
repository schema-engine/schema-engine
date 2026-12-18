# Derivations

A derivation is a function of named inputs that a form document names: it computes a value from fields (and from other
derivations) and holds the answer. See the [guide](https://schema-engine.com/docs/forms/derived-content).

- `defineDerivation` (`define-derivation.ts`) keeps a registration's types and hangs on it, under a symbol, the code the
  engine parses, checks and runs derivations with (`engine-support.ts`, typed by `support.ts`). A registration
  (`types.ts`) is `$type`, `metadata`, `schema` (the keys of the entry in the document), `input` (the resolved inputs),
  `output` (the answer) and `derive`. It has no forms type, so the registry stays validator-free like the others.
  Register it with `createFormEngine({ derivations: [...] })`, which takes no other object.
- The engine, `validateForm` and the runtime reach that code only through the registered derivations, so an application
  that never imports `defineDerivation` does not bundle it, and an engine with none does not run its checks.
- `reference.ts` is the document side: `inputs` maps each input name to a field path or to `{ $from, path? }`, a reference
  to the result of another derivation.
- `evaluate.ts` runs one registration over resolved inputs through `input`, `derive` and `output`, and never throws: the
  answer is a `DerivedResult` (`idle`, `ready` or `error`; `pending` comes with asynchronous derivations).
- The document checks (references, input names, sources, kinds, paths, cycles) live in
  [`lib/validate-form`](../engine/README.md#form-configuration-validation).

`derive` is synchronous in this version: a returned promise is an `error` result.
