import type { RegistrationMetadata } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { FormFetch } from '../lib/form-fetch.js';
import type { FormStateIssue } from '../state-container/types.js';
import type { SupportedDerivation } from './support.js';

/**
 * What `derive` receives: the inputs the derivation's `input` schema accepted, the entry's own keys, and the engine's
 * request function.
 *
 * @remarks
 * `signal` is never aborted while derivations are synchronous. It is part of the contract so that a `derive` written
 * today needs no change when a derivation may run over time. `fetch` is the engine's `fetch`.
 */
export interface DeriveContext<TConfig = unknown, TInput = unknown> {
	readonly inputs: TInput;
	readonly config: TConfig;
	readonly signal: AbortSignal;
	readonly fetch: FormFetch;
}

/**
 * A function of named inputs that a form document can name: the registration of a derivation kind.
 *
 * @remarks
 * It declares no forms type: `schema` checks the keys of the entry in the document, `input` checks the resolved values of
 * the inputs, `output` checks what `derive` returned, and `derive` computes. The engine runs them in that order and holds
 * the answer as a {@link DerivedResult}; a bad answer is an `error` result and never a throw into a renderer.
 *
 * `derive` must be pure: the same inputs and config always give the same answer, because the engine reuses a result for
 * inputs that did not change. It cannot read the clock, a random number or a module variable. The engine cannot check
 * that.
 *
 * @template TType - The `$type` the document names it by
 * @template TSchema - Standard Schema of the entry's own keys
 * @template TInput - Standard Schema of the resolved inputs
 * @template TOutput - Standard Schema of the answer
 */
export interface DerivationRegistration<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
	TInput extends StandardSchemaV1 = StandardSchemaV1,
	TOutput extends StandardSchemaV1 = StandardSchemaV1,
> {
	readonly $type: TType;
	readonly metadata: RegistrationMetadata;
	readonly schema: TSchema;
	readonly input: TInput;
	readonly output: TOutput;
	readonly derive: (
		context: DeriveContext<StandardSchemaV1.InferOutput<TSchema>, StandardSchemaV1.InferOutput<TInput>>,
	) => StandardSchemaV1.InferInput<TOutput>;
}

/** @remarks Runtime registry storage erases each registration's schemas; `defineDerivation` enforces how they relate. */
export type AnyDerivationRegistration = DerivationRegistration<string, any, any, any> & SupportedDerivation;

/** Why a derivation result holds no value or a failed one, as an issue the app's `formatIssue` can word. */
export type DerivationIssueType =
	'inputMismatch' | 'outputMismatch' | 'derivationFailed' | 'pathMissing' | 'upstreamFailed';

/**
 * An issue of a derivation result.
 *
 * @remarks
 * `type` is a {@link DerivationIssueType}. `params` name the derivation (`derivation`), its `$type` (`derivationType`)
 * and, for a mismatch, the `path` inside the data that failed. A `derivationFailed` that is not a throw names why in `reason`:
 * `'promise'` (`derive` answered with a promise), `'unregistered'` or `'selfReference'`. `params` never hold a value.
 * `message` is the text a thrown `Error` carried, for a host with no translation; the engine writes no text of its own.
 */
export interface DerivationIssue extends FormStateIssue {
	readonly source: 'derivation';
	readonly type: DerivationIssueType;
}

/**
 * What the engine holds for one derivation: `idle` until its inputs allow a run, `pending` while it runs, `ready` with
 * the answer, or `error` with why.
 *
 * @remarks
 * - `idle` with reason `absent`: an input is `undefined`, `''` or `null`, or sits in a field that takes no part. Nothing
 *   is wrong. With reason `invalid`: every input is present and the `input` schema refused one, and `issues` hold the paths
 *   and the schema's codes, never a value; or a derivation it reads is `invalid`, and the issue names the `input` and the
 *   `upstream` instead of a path.
 * - `pending` and `error` keep the last answer in `value`, so a display can stay stale while it revalidates.
 * - A synchronous derivation is `ready` in the same pass that made its inputs valid and is never `pending`.
 * - A dependent of a `pending` derivation is `pending`, and of an `error` one is `error` with the issue `upstreamFailed`.
 *
 * The same object comes back while nothing it depends on changes.
 */
export type DerivedResult<TOutput = unknown> =
	| { readonly status: 'idle'; readonly reason: 'absent' }
	| { readonly status: 'idle'; readonly reason: 'invalid'; readonly issues: readonly DerivationIssue[] }
	| { readonly status: 'pending'; readonly value: TOutput | undefined }
	| { readonly status: 'ready'; readonly value: TOutput }
	| { readonly status: 'error'; readonly value: TOutput | undefined; readonly issues: readonly DerivationIssue[] };
