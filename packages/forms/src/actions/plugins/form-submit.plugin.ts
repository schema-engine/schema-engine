import * as z from 'zod/mini';
import { isAbortError } from '@schema-engine/actions';
import type { BuilderActionRuntimeContext, BuilderActionRegistration, BuilderActionConfig } from '../../types/index.js';
import { loggableError, logger } from '../../lib/logger.js';
import { formDataEntries } from '../../lib/form-data-entries.js';
import { isPlainObject } from '../../lib/is-plain-object.js';
import { ENGINE_KEY_PREFIX } from '../../lib/reserved-path-keys.js';

/**
 * Form Submit Plugin Configuration
 */
export interface FormSubmitPluginConfig {
	/** Custom request adapter (axios, etc.); the engine's `context.fetch` by default. */
	request?: (url: string, options: RequestInit) => Promise<Response>;
	/**
	 * Transform data before sending.
	 *
	 * @remarks `data` is the form's values plus the context's `metadata` under `__metadata`, an engine-reserved key
	 * that no field or payload key can take.
	 */
	transformData?: (
		data: Record<string, unknown>,
		context: BuilderActionRuntimeContext<FormSubmitAction>,
	) => Record<string, unknown>;
	/** Handle successful response */
	onSuccess?: (data: unknown, context: BuilderActionRuntimeContext<FormSubmitAction>) => void;
	/** Handle error response */
	onError?: (error: Error, context: BuilderActionRuntimeContext<FormSubmitAction>) => void;
}

/** Schema for the `submit` action configuration. */
export const FormSubmitActionSchema = z.object({
	/** Optional description for documentation and debugging purposes */
	description: z.optional(z.string()),
	/** Target URL for form submission (supports both full URLs and relative paths) */
	endpoint: z.string().check(z.minLength(1, 'Endpoint cannot be empty')),
	/** HTTP method for the request */
	method: z._default(z.enum(['POST', 'PUT', 'PATCH']), 'POST'),
	/** Message to show on successful submission */
	successMessage: z.optional(z.string()),
	/** Message of a failure the response gives no `error`, `message` or `detail` for (a bare status, a network error). */
	errorMessage: z.optional(z.string()),
	/** URL to redirect to after successful submission (supports both full URLs and relative paths) */
	redirectUrl: z.optional(z.string().check(z.minLength(1, 'Redirect URL cannot be empty'))),
});

export type FormSubmitAction = BuilderActionConfig<'submit', typeof FormSubmitActionSchema>;

/** Whether a content type is JSON: a `json` subtype (`application/json`) or the `+json` suffix (RFC 6839), such as `application/problem+json`. */
function isJsonContentType(contentType: string | null): boolean {
	const essence = contentType?.split(';')[0].trim().toLowerCase() ?? '';
	return /^[^/]+\/(?:[^/]+\+)?json$/.test(essence);
}

/**
 * The data of a response: its JSON when its content type is JSON, its text otherwise, and `undefined` when it has
 * no body.
 *
 * @remarks
 * A 204, or any success with no body or a body that is not JSON, is still a success. A JSON body that does not parse
 * is logged and passed on as its text, since the server already answered.
 */
async function readResponseData(response: Response): Promise<unknown> {
	const text = await response.text();
	if (!text) return undefined;
	if (!isJsonContentType(response.headers.get('content-type'))) return text;
	try {
		return JSON.parse(text) as unknown;
	} catch (parseError) {
		logger.warn('Failed to parse JSON response', { error: loggableError(parseError) });
		return text;
	}
}

/**
 * The message a failed response's JSON body gives: its `error`, `message` or `detail`, the first that is text.
 *
 * @remarks `detail` is the RFC 9457 Problem Details explanation, the member `fromProblemDetails` reads as a message;
 * like it, `title` is not read, since it names the kind of problem rather than this occurrence.
 */
function errorMessageOf(data: unknown): string | undefined {
	if (!isPlainObject(data)) return undefined;
	return [data.error, data.message, data.detail].find(
		(text): text is string => typeof text === 'string' && text !== '',
	);
}

/** Creates a configured `submit` action registration. */
export function formSubmitPlugin(
	config: FormSubmitPluginConfig = {},
): BuilderActionRegistration<'submit', typeof FormSubmitActionSchema> {
	const { transformData = (data) => data, onSuccess = () => {}, onError = () => {} } = config;

	const handler = async (context: BuilderActionRuntimeContext<FormSubmitAction>) => {
		const action = context.config;
		const request = config.request ?? context.fetch;
		/** The failed response's own message, which outranks the action's `errorMessage`. */
		let serverMessage: string | undefined;

		try {
			const transformedData = transformData(
				{
					...context.formData,
					[`${ENGINE_KEY_PREFIX}metadata`]: context.metadata,
				},
				context,
			);

			const formData = new FormData();
			for (const [name, value] of formDataEntries(transformedData)) formData.append(name, value);
			const requestOptions = {
				method: action.method,
				body: formData,
				signal: context.signal,
			};

			const response = await request(action.endpoint, requestOptions);

			if (!response.ok) {
				serverMessage = errorMessageOf(await readResponseData(response));
				throw new Error(serverMessage ?? `HTTP ${response.status}: ${response.statusText}`);
			}

			const responseData = await readResponseData(response);

			onSuccess(responseData, context);

			return {
				success: true,
				message: action.successMessage || 'Form submitted successfully',
				data: responseData,
				redirectUrl: action.redirectUrl,
				shouldContinue: true,
			};
		} catch (error) {
			if (context.signal?.aborted && isAbortError(error)) throw error;
			const err = error instanceof Error ? error : new Error('Submit failed');

			onError(err, context);

			return {
				success: false,
				error: serverMessage ?? (action.errorMessage || err.message),
				cause: error,
				shouldContinue: false,
			};
		}
	};

	return {
		$type: 'submit',
		schema: FormSubmitActionSchema,
		metadata: {
			name: 'Submit Form',
			description: 'Submit form data to an endpoint',
			icon: 'send',
			defaultTriggers: ['form_submit'],
		},
		execute: handler,
	};
}
