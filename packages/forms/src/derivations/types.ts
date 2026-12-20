import type { RegistrationMetadata } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { FormFetch } from '../lib/form-fetch.js';
import type { FormStateIssue } from '../state-container/types.js';
import type { SupportedDerivation } from './support.js';

/**
 * What `derive` receives: the inputs the derivation's `input` schema accepted, the entry's own keys, a signal that ends
 * the run, and the request function it may use.
 *
 * @remarks
 * `fetch` is the engine's `fetch` inside the form's origin policy: it reaches the page's own origin and the engine's
 * `derivationOrigins`, follows a redirect only inside that set, and rejects for a response that is not 2xx, so `derive` need
 * not check `ok`. It rejects as soon as `signal` aborts.
 *
 * `signal` aborts when the inputs change, when they stop being usable (a field is hidden or cleared), when the form
 * resets and when the runtime unmounts. A `derive` that awaits its `fetch` needs to do nothing with it; one that waits on
 * something else should pass it on, because the answer of an aborted run is dropped but a `derive` that ignores `signal`
 * keeps running, and holds its derivation's lane until it settles: the next run waits for it.
 *
 * An asynchronous derivation (`async: true`) is not called before the form is mounted (server markup and the first
 * render must not request anything) or, where the entry sets `debounce`, before the wait ends.
 */
export interface DeriveContext<TConfig = unknown, TInput = unknown> {
	readonly inputs: TInput;
	readonly config: TConfig;
	readonly signal: AbortSignal;
	readonly fetch: FormFetch;
}

/** What `derive` answers: the answer, or a promise of it for a derivation declared `async: true`. */
export type DerivationAnswer<TOutput extends StandardSchemaV1> =
	StandardSchemaV1.InferInput<TOutput> | Promise<StandardSchemaV1.InferInput<TOutput>>;

/**
 * A function of named inputs that a form document can name: the registration of a derivation kind.
 *
 * @remarks
 * It declares no forms type: `schema` checks the keys of the entry in the document, `input` checks the resolved values of
 * the inputs, `output` checks what `derive` returned, and `derive` computes. The engine runs them in that order and holds
 * the answer as a {@link DerivedResult}; a bad answer is an `error` result and never a throw into a renderer.
 *
 * A derivation answers at once, or over time, and says which: `async: true` declares that `derive` returns a promise of the
 * answer, and the engine schedules it (lane, debounce, origins) before it calls `derive`, never before the form is mounted.
 * Without it `derive` returns the answer, and one that returns a promise anyway is an `error` result (`derivationFailed`,
 * reason `'promise'`). The types tie the two together. A synchronous one must be pure: the same inputs and config
 * always give the same answer, because the engine reuses a result for inputs that did not change. It cannot read the clock,
 * a random number or a module variable. The engine cannot check that. An asynchronous one is held while it runs (`pending`)
 * and its answer is kept for the inputs it was asked, so it should give the same answer for them within a session.
 *
 * @template TType - The `$type` the document names it by
 * @template TSchema - Standard Schema of the entry's own keys
 * @template TInput - Standard Schema of the resolved inputs
 * @template TOutput - Standard Schema of the answer
 * @template TAnswer - What `derive` returns: the answer, or a promise of it where `async` is `true`
 */
export interface DerivationRegistration<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
	TInput extends StandardSchemaV1 = StandardSchemaV1,
	TOutput extends StandardSchemaV1 = StandardSchemaV1,
	TAnswer extends DerivationAnswer<TOutput> = StandardSchemaV1.InferInput<TOutput>,
> {
	readonly $type: TType;
	readonly metadata: RegistrationMetadata;
	readonly schema: TSchema;
	readonly input: TInput;
	readonly output: TOutput;
	/** `true` when `derive` returns a promise of the answer; absent or `false` when it returns the answer. */
	readonly async?: boolean;
	readonly derive: (
		context: DeriveContext<StandardSchemaV1.InferOutput<TSchema>, StandardSchemaV1.InferOutput<TInput>>,
	) => TAnswer;
}

/**
 * @remarks
 * Runtime registry storage erases each registration's schemas; `defineDerivation` enforces how they relate. It is a union by
 * `async`, so code that tests `registration.async` knows what `derive` returns.
 */
export type AnyDerivationRegistration = (
	| (DerivationRegistration<string, any, any, any, any> & { readonly async?: false })
	| (DerivationRegistration<string, any, any, any, any> & { readonly async: true })
) &
	SupportedDerivation;

/** Why a derivation result holds no value or a failed one, as an issue the app's `formatIssue` can word. */
export type DerivationIssueType =
	'inputMismatch' | 'outputMismatch' | 'derivationFailed' | 'originRefused' | 'pathMissing' | 'upstreamFailed';

/**
 * An issue of a derivation result.
 *
 * @remarks
 * `type` is a {@link DerivationIssueType}. `params` name the derivation (`derivation`), its `$type` (`derivationType`)
 * and, for a mismatch, the `path` inside the data that failed. A `derivationFailed` that is not a throw of `derive` names
 * why in `reason`: `'unregistered'`, `'selfReference'`, `'threw'` (`derive` threw or rejected), `'inputSchema'` or
 * `'outputSchema'` (a schema threw instead of answering, as an asynchronous one does), `'promise'` (`derive`
 * returned a promise without `async: true`), `'status'` (the response was not 2xx, with its `status`), `'network'`
 * (the request failed) or `'timeout'` and `'aborted'` (`derive` ended its own request with a signal it passed). An
 * `originRefused` has `reason` `'origin'` (with the `origin` that was refused, when the URL resolved) or `'redirect'`
 * (a redirect that could not be checked). `params` never hold a value.
 * `message` is the text of an `Error` the application's `derive` threw, for a host with no translation; the engine writes
 * no text of its own, so an issue of the engine has none.
 *
 * It has a source of its own, not one of `FormStateSource`, so a derivation's result never reaches code that reads the
 * sources of a form's issues.
 */
export interface DerivationIssue extends Omit<FormStateIssue, 'source'> {
	readonly source: 'derivation';
	readonly type: DerivationIssueType;
}

/**
 * What the engine holds for one derivation: `idle` until its inputs allow a run, `pending` while it runs, `ready` with
 * the answer, or `error` with why.
 *
 * @remarks
 * - `idle` with reason `unmounted`: an asynchronous derivation read before the form is mounted, which runs once it is.
 * - `idle` with reason `hidden`: an asynchronous derivation with no settled result for its inputs of now, while every element that binds it, and
 *   every derivation that reads it, is hidden. It runs once one of them shows and reads it.
 * - `idle` with reason `absent`: an input is `undefined`, `''` or `null`, or sits in a field that takes no part. Nothing
 *   is wrong. With reason `invalid`: every input is present and the `input` schema refused one, and `issues` hold the paths
 *   and the schema's codes, never a value; or a derivation it reads is `invalid`, and the issue names the `input` and the
 *   `upstream` instead of a path.
 * - `pending` and `error` keep the last answer in `value`, so a display can stay stale while it revalidates.
 * - A synchronous derivation is `ready` in the same pass that made its inputs valid and is never `pending`.
 * - A dependent of a `pending` derivation is `pending`, and of an `error` one is `error` with the issue `upstreamFailed`,
 *   when its own field inputs are present: with one of them empty it is `idle` with reason `absent`.
 *
 * The same object comes back while nothing it depends on changes.
 */
export type DerivedResult<TOutput = unknown> =
	| { readonly status: 'idle'; readonly reason: 'absent' | 'unmounted' | 'hidden' }
	| { readonly status: 'idle'; readonly reason: 'invalid'; readonly issues: readonly DerivationIssue[] }
	| { readonly status: 'pending'; readonly value: TOutput | undefined }
	| { readonly status: 'ready'; readonly value: TOutput }
	| { readonly status: 'error'; readonly value: TOutput | undefined; readonly issues: readonly DerivationIssue[] };

/**
 * What `runDerivation` gives for a registration: a result for one that answers at once, a promise of it for one
 * declared `async: true`, and either when the registration's type does not say which (`async?: boolean`).
 */
export type DerivationRun<TRegistration extends AnyDerivationRegistration> = TRegistration['async'] extends true
	? Promise<DerivedResult>
	: TRegistration['async'] extends false | undefined
		? DerivedResult
		: DerivedResult | Promise<DerivedResult>;
