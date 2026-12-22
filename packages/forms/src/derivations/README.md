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
- `evaluate.ts` runs one registration over resolved inputs through `input`, `derive` and `output`, and never throws or
  rejects: the answer is a `DerivedResult`, at once for a `derive` that answers at once and as a promise of one that
  answers with a promise. `idle`, `ready` and `error` come from it; `pending` is the store's.
- `origin-fetch.ts` is the `fetch` a `derive` receives: the engine's `fetch` inside the origin policy (the page's origin,
  `derivationOrigins`, redirects followed and checked hop by hop, a non-2xx response rejected), aborting with the run.
- `derived-store.ts` holds the results of one form (see below).
- `bound-props.ts` binds an element's props to results: the widening of the element's schema (a reference or a literal
  at a bindable key, `anyOf` in the JSON Schema, for a Zod schema and for a Standard JSON Schema provider), and the
  resolution of a bound key per destination (`pathMissing`, `outputMismatch`), memoized per config and reader. It
  also leaves out of an element's `bindable` a key its schema cannot take (missing or required), and words the refusal of
  a document that binds one. The check of the keys the engine owns, `lib/assert-bindable.ts`, is not here: it runs
  whether or not derivations are registered. `bound-readers.ts` lists the concrete paths the bound elements of a form take part at (rows expanded over
  the live values), which the store uses to abort a request nothing that takes part reads any more. `lib/bound-props.ts` is
  `resolveBoundProps`, which both renderers call. Like the rest, this code is reached only through a registered
  derivation, so an engine with none holds none of it.
- The types follow the engine (`types/bound-props.ts`, `builder/types.utils.ts`): an element map is the parsed
  configs themselves unless the engine registers a derivation, when each bindable key also takes a reference.
  `defineForm` narrows that to the keys its literal config writes a reference on. A registration that names its keys
  only as strings may bind any key its schema can leave out. The built-in `options` are required, and marked
  `BoundFallback` (`types/bound-fallback.ts`) with the list `[]` they read until a result arrives, so a document writes a
  list or a reference there and the key is bindable all the same.
- `bound-values.ts` is what judges a bound choice: `boundValueSchema` (in `lib/normalized-form-config.ts`) builds the value
  schema of a field from the element's own declaration with its bound props resolved, and the store's `valueSchema` answers
  it to the container (`createFormRuntime` gives it to `createRuntimeContainer`): `now`
  answers it at once, or `'pending'` while a result it reads is on its way, and `settled` resolves it once none is, which
  a check awaits. A result that is `pending` or `error` is read as its last good value, and an `idle` one as `[]`. A
  waiting check is given up (`overtaken`) when its signal aborts, or by a reset or an unmount, and a runtime not mounted gives up a check of a list a derivation has yet to run for. The store also has
  a touched field, or one already showing an error, checked again when its resolved props changed; the container leaves a
  field a check is running for to that check, which has it checked again if the list it used was replaced.
- `bound-defaults.ts` binds a field's `defaultValue`. Normalization moves the reference out of the element into a mark
  (`lib/bound-default.ts`), so every reader of values sees no default, and the runtime gives the container the hooks
  (`ContainerInternals.bind`) that follow the derivations: after each commit, each field that takes part, that the user
  has not taken over and that no given value pins holds what its derivation answers, as its default and its value,
  whether or not the answer moved. A field is the user's from a write that changes it
  away from its default until one changes it back, or a reset; `dirty` alone would hand it back as soon as an answer
  equalled what they wrote. The container's snapshot lists those fields as `owned`, which a hydration, a runtime
  that replaces this one and the `owned` of `createFormRuntime` and of `reset(values, { owned })` start from (a stored record). An explicit check waits for the derivations that write what it checks and for the options
  that judge it, and a value the application gave for a bound path is pinned until the derivation's inputs change.
- The document checks (references, input names, sources, kinds, paths, cycles) live in
  [`lib/validate-form`](../engine/README.md#form-configuration-validation).

## The store

A registration says whether `derive` returns the answer or a promise of it (`async: true`), and the store schedules an
asynchronous one before it calls `derive`. A synchronous derivation is
`ready` in the pass that made its inputs valid and is never `pending`. An asynchronous one has a lane of its own: one run
in flight, the newest inputs waiting behind it (never overlapping), the run aborted and its answer dropped when the inputs
change, stop being usable, the form resets or the runtime unmounts. A `derive` that ignores its signal
holds its lane until it settles. `invalidate()` (called by the runtime for each change of the container) compares each run in flight or waiting with the
inputs it would be asked now, in a pass that holds, releases and starts nothing, and aborts the ones the change overtook;
an answer that settles is applied only when its inputs are still the current ones, and a wait that ends over inputs nothing
read again starts nothing. A run whose derivation is read only by bound elements, directly or through another derivation, and none of them takes part (hidden or in a skipped step), is aborted and released the same way; a derivation no bound element and no derivation reads is never aborted for that reason. Nor is one started while
nothing that takes part reads it: the plan of a derivation that runs over time keeps the settled result it has for the inputs of now, an `error` included, and else answers `idle` (reason `hidden`), so any reader may ask at any time, and is never told that an answer for other inputs is `ready`. A release drops a run; the last answer is still held in `value` when it is asked again. `retry(id)` (the runtime's `retryDerived`) reads the result of now in a dry pass and, when it is an `error`, drops it and the errors of what it reads, then asks again with the wait of a `debounce` ended; besides a reset and a new mount, nothing else asks a failed derivation again for the same inputs. An answer is applied from a promise nobody awaits, so the store logs what a subscriber throws then, after the lane is settled and the waiting checks are woken. The store reads lazily, so a derivation nobody reads does not run, and tells
`runtime.subscribe` listeners when an answer settles, since no snapshot of the runtime changes with it. `getServer(id)` (the runtime's
`getServerDerived`) answers in a pass over the container's server snapshot that reads nothing held or cached since, so a
renderer that hydrates late still sees what the server printed. Before mount
asynchronous derivations are `idle` (reason `unmounted`) and `derive` is not called: not before mount, not before a
debounce wait ends, and once per run.
