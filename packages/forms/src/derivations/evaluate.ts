import { safeParseStandardSchema } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { FormFetch } from '../lib/form-fetch.js';
import type { AnyDerivationRegistration, DerivationIssue, DerivationIssueType, DerivedResult } from './types.js';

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
	/** Told what `derive` threw, which the result keeps only as text, so the runtime can log the error itself. */
	readonly onThrow?: (error: unknown) => void;
}

/**
 * Runs one derivation once: its `input` schema over the inputs, `derive`, then its `output` schema over the answer.
 *
 * @remarks
 * The one place a registration is run, shared by the form runtime and by `runDerivation` of `@schema-engine/forms/testing`,
 * so a test fails exactly where the engine would give `error`. It never throws: an input that is not all present is
 * `idle` (`absent`), one the `input` schema refuses is `idle` (`invalid`, with the paths and codes), a throw of `derive`
 * is `error` (`derivationFailed`) and an answer `output` refuses is `error` (`outputMismatch`). A `derive` that returns
 * a promise is `error` too, since a derivation runs synchronously for now.
 */
export function evaluateDerivation(
	registration: AnyDerivationRegistration,
	derivation: { readonly id: string; readonly $type: string },
	options: RunOptions,
): DerivedResult {
	const failed = (params: Record<string, unknown>, message?: string): DerivedResult => ({
		status: 'error',
		value: undefined,
		issues: [derivationIssue('derivationFailed', derivation, params, message)],
	});
	try {
		if (Object.values(options.inputs).some(isAbsent)) return ABSENT;
		const inputs = safeParseStandardSchema(registration.input, options.inputs);
		if (!inputs.success) {
			return {
				status: 'idle',
				reason: 'invalid',
				issues: schemaIssues('inputMismatch', derivation, inputs.error.issues),
			};
		}
		const answer: unknown = registration.derive({
			inputs: inputs.data,
			config: options.config,
			signal: options.signal,
			fetch: options.fetch,
		});
		if (typeof (answer as PromiseLike<unknown> | null)?.then === 'function') {
			(answer as Promise<unknown>).catch(() => undefined);
			return failed({ reason: 'promise' });
		}
		const output = safeParseStandardSchema(registration.output, answer);
		if (!output.success) {
			return {
				status: 'error',
				value: undefined,
				issues: schemaIssues('outputMismatch', derivation, output.error.issues),
			};
		}
		return { status: 'ready', value: output.data };
	} catch (error) {
		options.onThrow?.(error);
		return failed({}, error instanceof Error ? error.message : undefined);
	}
}
