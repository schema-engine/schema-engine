import { safeParseStandardSchema } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { FormFetch } from '../lib/form-fetch.js';
import { DerivationRequestError } from './origin-fetch.js';
import type {
	AnyDerivationRegistration,
	DerivationIssue,
	DerivationIssueType,
	DerivationRun,
	DerivedResult,
} from './types.js';

/** The result of a derivation whose inputs are not all present. */
export const ABSENT: DerivedResult = Object.freeze({ status: 'idle', reason: 'absent' });

/** Whether an input counts as not given: `undefined`, `''` or `null`, the empty values every optional field may hold. */
export const isAbsent = (value: unknown): boolean => value === undefined || value === '' || value === null;

/** The dotted text of the path a schema reported an issue at. */
export const pathText = (path: StandardSchemaV1.Issue['path']): string =>
	(path ?? []).map((segment) => String(typeof segment === 'object' ? segment.key : segment)).join('.');

/**
 * An issue of a derivation result. `params` name the derivation and its `$type`, and the `path` inside the data where
 * a schema refused it; they never hold a value.
 */
export function derivationIssue(
	type: DerivationIssueType,
	derivation: { readonly id: string; readonly $type: string },
	params: Readonly<Record<string, unknown>> = {},
	message?: string,
): DerivationIssue {
	return {
		type,
		source: 'derivation',
		params: { derivation: derivation.id, derivationType: derivation.$type, ...params },
		...(message ? { message } : {}),
	};
}

/** The issues of a refused schema, each at its path, with the schema library's own `code` when it has one. */
function schemaIssues(
	type: 'inputMismatch' | 'outputMismatch',
	derivation: { readonly id: string; readonly $type: string },
	issues: readonly StandardSchemaV1.Issue[],
): DerivationIssue[] {
	return issues.map((issue) => {
		const { code } = issue as { code?: unknown };
		return derivationIssue(type, derivation, {
			path: pathText(issue.path),
			...(typeof code === 'string' ? { code } : {}),
		});
	});
}

/** What a derivation's own function needs to run once. */
export interface RunOptions {
	/** The entry's own keys, as the registration's `schema` parsed them. */
	readonly config: unknown;
	/** The resolved value of each input, by name. */
	readonly inputs: Readonly<Record<string, unknown>>;
	readonly signal: AbortSignal;
	readonly fetch: FormFetch;
	/** Told what `derive` threw or rejected with, which the result keeps only as text, so the runtime can log the error itself. */
	readonly onThrow?: (error: unknown) => void;
}

type DerivationIdentity = { readonly id: string; readonly $type: string };

/** The inputs `derive` receives, or the result that says why it cannot run. */
export type PreparedInputs =
	{ readonly ready: true; readonly inputs: unknown } | { readonly ready: false; readonly result: DerivedResult };

/**
 * Decides whether a derivation can run over `inputs`: `idle` (`absent`) when one is `undefined`, `''` or `null`, `idle`
 * (`invalid`, with the paths and codes) when the `input` schema refuses them, else the inputs as the schema parsed them.
 */
export function prepareInputs(
	registration: AnyDerivationRegistration,
	derivation: DerivationIdentity,
	inputs: Readonly<Record<string, unknown>>,
): PreparedInputs {
	if (Object.values(inputs).some(isAbsent)) return { ready: false, result: ABSENT };
	let parsed: ReturnType<typeof safeParseStandardSchema>;
	try {
		parsed = safeParseStandardSchema(registration.input, inputs);
	} catch {
		return { ready: false, result: schemaThrew('inputSchema', derivation) };
	}
	if (parsed.success) return { ready: true, inputs: parsed.data };
	return {
		ready: false,
		result: {
			status: 'idle',
			reason: 'invalid',
			issues: schemaIssues('inputMismatch', derivation, parsed.error.issues),
		},
	};
}

/** The result for a schema that threw instead of answering, which one that validates asynchronously does: named by `reason`, with no text. */
const schemaThrew = (reason: 'inputSchema' | 'outputSchema', derivation: DerivationIdentity): DerivedResult => ({
	status: 'error',
	value: undefined,
	issues: [derivationIssue('derivationFailed', derivation, { reason })],
});

/**
 * The issue a thrown or rejected value becomes, and no text of the engine's own.
 *
 * @remarks
 * A request the engine refused ({@link DerivationRequestError}) is worded by its `failure` and params alone. Anything else
 * is `derivationFailed` with reason `threw`, carrying the message of the `Error`, which is the author's text.
 */
function failureIssue(derivation: DerivationIdentity, error: unknown): DerivationIssue {
	if (error instanceof DerivationRequestError) {
		const { failure, origin, status } = error;
		if (failure === 'origin' || failure === 'redirect') {
			return derivationIssue('originRefused', derivation, { reason: failure, ...(origin ? { origin } : {}) });
		}
		return derivationIssue('derivationFailed', derivation, {
			reason: failure,
			...(status === undefined ? {} : { status }),
		});
	}
	return derivationIssue(
		'derivationFailed',
		derivation,
		{ reason: 'threw' },
		error instanceof Error ? error.message : undefined,
	);
}

/**
 * Runs `derive` over inputs `prepareInputs` accepted, then the `output` schema over its answer.
 *
 * @remarks
 * Never throws and never rejects. A registration declared `async: true` always gives a promise of the result, however it
 * ended; any other gives the result at once. A `derive` that returns a promise without the declaration is an `error`
 * result (reason `asyncUndeclared`) and its promise is left to settle unobserved. A schema that throws instead of
 * answering is `error` with reason `outputSchema`, never the text it threw.
 *
 * The result is cast to {@link DerivationRun}, since a conditional type of a generic cannot be satisfied by the one body
 * that serves both kinds: `registration.async` decides which it is.
 */
export function answerDerivation<TRegistration extends AnyDerivationRegistration>(
	registration: TRegistration,
	derivation: DerivationIdentity,
	inputs: unknown,
	options: RunOptions,
): DerivationRun<TRegistration> {
	return answer(registration, derivation, inputs, options) as DerivationRun<TRegistration>;
}

function answer(
	registration: AnyDerivationRegistration,
	derivation: DerivationIdentity,
	inputs: unknown,
	options: RunOptions,
): DerivedResult | Promise<DerivedResult> {
	const failed = (error: unknown): DerivedResult => {
		options.onThrow?.(error);
		return { status: 'error', value: undefined, issues: [failureIssue(derivation, error)] };
	};
	const checked = (value: unknown): DerivedResult => {
		let output: ReturnType<typeof safeParseStandardSchema>;
		try {
			output = safeParseStandardSchema(registration.output, value);
		} catch {
			return schemaThrew('outputSchema', derivation);
		}
		if (output.success) return { status: 'ready', value: output.data };
		return {
			status: 'error',
			value: undefined,
			issues: schemaIssues('outputMismatch', derivation, output.error.issues),
		};
	};
	const overTime = registration.async === true;
	let result: unknown;
	try {
		result = registration.derive({
			inputs,
			config: options.config,
			signal: options.signal,
			fetch: options.fetch,
		});
	} catch (error) {
		return overTime ? Promise.resolve(failed(error)) : failed(error);
	}
	if (overTime) return Promise.resolve(result).then(checked, failed);
	if (typeof (result as PromiseLike<unknown> | null)?.then === 'function') {
		Promise.resolve(result).catch(() => undefined);
		return {
			status: 'error',
			value: undefined,
			issues: [derivationIssue('derivationFailed', derivation, { reason: 'asyncUndeclared' })],
		};
	}
	return checked(result);
}

/**
 * Runs one derivation once: its `input` schema over the inputs, `derive`, then its `output` schema over the answer.
 *
 * @remarks
 * The one place a registration is run, shared by the form runtime and by `runDerivation` of `@schema-engine/forms/testing`,
 * so a test fails exactly where the engine would give `error`. It never throws: an input that is not all present is
 * `idle` (`absent`), one the `input` schema refuses is `idle` (`invalid`, with the paths and codes), a throw or rejection
 * of `derive` is `error` (`derivationFailed`, or `originRefused` for a request the engine refused) and an answer `output`
 * refuses is `error` (`outputMismatch`). A synchronous derivation gives the result, one declared `async: true` always a
 * promise of it, also for an input that is absent or invalid.
 */
export function evaluateDerivation<TRegistration extends AnyDerivationRegistration>(
	registration: TRegistration,
	derivation: DerivationIdentity,
	options: RunOptions,
): DerivationRun<TRegistration> {
	const prepared = prepareInputs(registration, derivation, options.inputs);
	if (prepared.ready) return answerDerivation(registration, derivation, prepared.inputs, options);
	const { result } = prepared;
	return (registration.async === true ? Promise.resolve(result) : result) as DerivationRun<TRegistration>;
}
